import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocsFromServer,
  increment,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'

import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'
import { siteConfig } from '@/lib/site-config'
import { saveDemoTrip } from '@/lib/demo/trip-storage'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { CreateTripInput } from '@/lib/types/trip'

export type JoinTripResult =
  | { ok: true; tripId: string }
  | {
      ok: false
      code: 'not-configured' | 'not-found' | 'already-member' | 'unauthenticated' | 'permission-denied' | 'unknown'
      message: string
    }

export type CreateTripResult =
  | { ok: true; source: 'demo' | 'live'; tripId: string }
  | { ok: false; code: 'not-configured' | 'permission-denied' | 'unauthenticated' | 'unknown'; message: string }

export type EnsureInviteCodeResult =
  | { ok: true; code: string }
  | { ok: false; code: 'not-configured' | 'not-admin' | 'permission-denied' | 'unknown'; message: string }

export type TripMutationResult =
  | { ok: true }
  | { ok: false; code: 'not-configured' | 'not-admin' | 'not-member' | 'not-found' | 'closed' | 'conflict' | 'invalid' | 'permission-denied' | 'unknown'; message: string }

export interface TripService {
  joinByInviteCode(code: string): Promise<JoinTripResult>
  createTrip(input: CreateTripInput, creator: DashboardUser): Promise<CreateTripResult>
  ensureInviteCode(tripId: string): Promise<EnsureInviteCodeResult>
  updateTripDetails(tripId: string, input: CreateTripInput, expectedVersion: string): Promise<TripMutationResult>
  saveItinerary(tripId: string, stops: CreateTripInput['stops'], expectedVersion: string): Promise<TripMutationResult>
  setTripClosed(tripId: string, closed: boolean): Promise<TripMutationResult>
}

function firebaseErrorCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function createInviteCode() {
  const bytes = new Uint8Array(6)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join('')
}

function normalizeCode(value: string) {
  return value.trim().replace(/[\s-]/g, '').toUpperCase()
}

function toStopDocument(stop: CreateTripInput['stops'][number], order: number) {
  const data: Record<string, unknown> = { id: stop.id, name: stop.name.trim(), order }
  if (stop.arrivalAt) data.arrivalAt = stop.arrivalAt
  if (stop.departureAt) data.departureAt = stop.departureAt
  if (stop.stayDuration) data.stayDuration = stop.stayDuration
  if (stop.notes) data.notes = stop.notes
  if (stop.modeToNext) data.modeToNext = stop.modeToNext
  return data
}

function mapTripMutationError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : ''
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : ''
  const known: Record<string, { code: 'not-admin' | 'not-member' | 'not-found' | 'closed' | 'conflict' | 'invalid'; message: string }> = {
    TRIP_NOT_FOUND: { code: 'not-found', message: 'This trip no longer exists.' },
    TRIP_NOT_MEMBER: { code: 'not-member', message: 'Only active trip members can change this trip.' },
    TRIP_NOT_ADMIN: { code: 'not-admin', message: 'Only the Trip Admin can change trip details or the itinerary.' },
    TRIP_CLOSED: { code: 'closed', message: 'This trip is closed. Reopen it before making changes.' },
    TRIP_CONFLICT: { code: 'conflict', message: 'Someone else changed this trip. Refresh and review the latest version before saving again.' },
    STOP_ENDPOINT: { code: 'invalid', message: 'The starting point and final destination cannot be removed or reordered.' },
    STOP_INVALID: { code: 'invalid', message: 'The itinerary needs a start, a destination, unique stop IDs and non-empty stop names.' },
    TRIP_CURRENCY_LOCKED: { code: 'invalid', message: 'Trip currency is fixed once the trip is created.' },
  }
  if (known[message]) return { ok: false as const, ...known[message] }
  if (code === 'permission-denied') return { ok: false as const, code: 'permission-denied' as const, message: 'Firestore denied this change. Refresh and check your Admin permissions.' }
  return { ok: false as const, code: 'unknown' as const, message: error instanceof Error ? error.message : fallback }
}

const tripServiceImplementation: TripService = {
  async ensureInviteCode(tripId) {
    const user = getFirebaseAuth()?.currentUser
    const db = getFirestoreDb()
    if (!user || !db) {
      return {
        ok: false,
        code: 'not-configured',
        message: 'Sign in to generate a trip invitation.',
      }
    }

    try {
      return await runTransaction(db, async (transaction) => {
        const tripRef = doc(db, 'trips', tripId)
        const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
        const [tripSnapshot, memberSnapshot] = await Promise.all([
          transaction.get(tripRef),
          transaction.get(memberRef),
        ])

        if (!tripSnapshot.exists() || !memberSnapshot.exists()) {
          return {
            ok: false as const,
            code: 'not-admin' as const,
            message: 'You must be a trip member to generate an invitation.',
          }
        }

        const trip = tripSnapshot.data()
        const member = memberSnapshot.data()
        if (typeof trip.inviteCode === 'string' && trip.inviteCode) {
          return { ok: true as const, code: trip.inviteCode }
        }
        if (member.role !== 'admin') {
          return {
            ok: false as const,
            code: 'not-admin' as const,
            message: 'Only the trip Admin can create an invitation code.',
          }
        }

        const inviteCode = createInviteCode()
        const inviteRef = doc(db, 'inviteCodes', inviteCode)
        const rawMemberIds: unknown[] = Array.isArray(trip.memberIds) ? trip.memberIds : []
        const seen = new Set<string>()
        const memberIds: string[] = []
        for (const candidate of [...rawMemberIds, trip.createdBy, user.uid]) {
          if (typeof candidate === 'string' && candidate.trim() && !seen.has(candidate)) {
            seen.add(candidate)
            memberIds.push(candidate)
          }
        }

        transaction.update(tripRef, {
          inviteCode,
          memberIds,
          memberCount: memberIds.length,
          updatedAt: serverTimestamp(),
        })
        transaction.set(inviteRef, {
          tripId,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          status: 'active',
        })

        return { ok: true as const, code: inviteCode }
      })
    } catch (error) {
      if (firebaseErrorCode(error) === 'permission-denied') {
        return {
          ok: false,
          code: 'permission-denied',
          message: 'You do not have permission to create an invitation for this trip.',
        }
      }
      return {
        ok: false,
        code: 'unknown',
        message: error instanceof Error ? error.message : 'The invitation code could not be created.',
      }
    }
  },

  async joinByInviteCode(rawCode) {
    const auth = getFirebaseAuth()
    const user = auth?.currentUser
    if (!user) {
      return {
        ok: false,
        code: 'unauthenticated',
        message: 'Log in or create an account before joining this trip.',
      }
    }

    const code = normalizeCode(rawCode)
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return { ok: false, code: 'not-found', message: 'Enter a valid six-character trip code.' }
    }

    const db = getFirestoreDb()
    if (!db) {
      return {
        ok: false,
        code: 'not-configured',
        message: 'Trip lookup is temporarily unavailable. Please try again in a moment.',
      }
    }

    try {
      return await runTransaction(db, async (transaction) => {
        const inviteRef = doc(db, 'inviteCodes', code)
        const inviteSnapshot = await transaction.get(inviteRef)
        if (!inviteSnapshot.exists() || inviteSnapshot.data().status !== 'active') {
          return {
            ok: false as const,
            code: 'not-found' as const,
            message: 'We could not find an active trip with that code. Check it and try again.',
          }
        }

        const invite = inviteSnapshot.data()
        const tripId = typeof invite.tripId === 'string' ? invite.tripId : ''
        if (!tripId) {
          return {
            ok: false as const,
            code: 'not-found' as const,
            message: 'This invitation is no longer valid.',
          }
        }

        const tripRef = doc(db, 'trips', tripId)
        const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
        const userProfileRef = doc(db, 'users', user.uid)
        const [memberSnapshot, userProfileSnapshot] = await Promise.all([
          transaction.get(memberRef),
          transaction.get(userProfileRef),
        ])

        if (memberSnapshot.exists()) {
          return {
            ok: false as const,
            code: 'already-member' as const,
            message: 'You are already a member of this trip.',
          }
        }

        const profileData = userProfileSnapshot.exists() ? userProfileSnapshot.data() : null
        const displayName =
          (typeof profileData?.displayName === 'string' && profileData.displayName.trim()) ||
          user.displayName?.trim() ||
          'TripSplit traveller'
        const tripSplitId =
          typeof profileData?.tripSplitId === 'string' ? profileData.tripSplitId : ''

        transaction.set(memberRef, {
          userId: user.uid,
          name: displayName,
          tripSplitId,
          role: 'member',
          status: 'joined',
          joinedAt: serverTimestamp(),
          inviteCode: code,
        })
        transaction.update(tripRef, {
          memberIds: arrayUnion(user.uid),
          memberCount: increment(1),
          updatedAt: serverTimestamp(),
        })

        return { ok: true as const, tripId }
      })
    } catch (error) {
      const code = firebaseErrorCode(error)
      if (code === 'permission-denied') {
        return {
          ok: false,
          code: 'permission-denied',
          message: 'This trip is closed or no longer accepting this invite code.',
        }
      }
      if (code === 'unauthenticated') {
        return {
          ok: false,
          code: 'unauthenticated',
          message: 'Your sign-in session expired. Log in again and retry the invitation.',
        }
      }
      return {
        ok: false,
        code: 'unknown',
        message: error instanceof Error ? error.message : 'We could not join this trip. Please try again.',
      }
    }
  },

  async createTrip(input, creator) {
    const auth = getFirebaseAuth()
    const signedInUser = auth?.currentUser

    if (!signedInUser) {
      if (!siteConfig.demoPreviewMode) {
        return {
          ok: false,
          code: 'unauthenticated',
          message: 'Please sign in before creating a shared trip.',
        }
      }

      try {
        const record = saveDemoTrip(input, creator)
        return { ok: true, source: 'demo', tripId: record.id }
      } catch (error) {
        return {
          ok: false,
          code: 'unknown',
          message: error instanceof Error ? error.message : 'Your trip could not be saved right now.',
        }
      }
    }

    if (creator.id !== signedInUser.uid) {
      return {
        ok: false,
        code: 'unauthenticated',
        message: 'Your sign-in session changed. Refresh the page and try creating the trip again.',
      }
    }

    const db = getFirestoreDb()
    if (!db) {
      return {
        ok: false,
        code: 'not-configured',
        message: 'Trip creation is temporarily unavailable. Please try again in a moment.',
      }
    }

    try {
      const profileSnap = await getDoc(doc(db, 'users', signedInUser.uid)).catch(() => null)
      const profileData = profileSnap?.exists() ? profileSnap.data() : null
      const creatorName =
        (typeof profileData?.displayName === 'string' && profileData.displayName.trim()) ||
        creator.displayName
      const creatorTripSplitId =
        typeof profileData?.tripSplitId === 'string' ? profileData.tripSplitId : ''

      const tripRef = doc(collection(db, 'trips'))
      const memberRef = doc(db, 'trips', tripRef.id, 'members', signedInUser.uid)
      const orderedStops = [...input.stops].sort((a, b) => a.order - b.order)
      const route = orderedStops.map((stop) => stop.name)
      const inviteCode = createInviteCode()
      const inviteRef = doc(db, 'inviteCodes', inviteCode)
      const batch = writeBatch(db)

      batch.set(tripRef, {
        name: input.name,
        origin: input.origin,
        destination: input.destination,
        startDate: input.startDate,
        endDate: input.endDate,
        baseCurrency: input.baseCurrency,
        description: input.description ?? '',
        cover: input.cover ?? null,
        route,
        inviteCode,
        memberIds: [signedInUser.uid],
        createdBy: signedInUser.uid,
        createdByName: creatorName,
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      batch.set(memberRef, {
        userId: signedInUser.uid,
        name: creatorName,
        tripSplitId: creatorTripSplitId,
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })

      batch.set(inviteRef, {
        tripId: tripRef.id,
        createdBy: signedInUser.uid,
        createdAt: serverTimestamp(),
        status: 'active',
      })

      for (const stop of orderedStops) {
        const stopRef = doc(db, 'trips', tripRef.id, 'stops', stop.id)
        const stopData: Record<string, unknown> = {
          id: stop.id,
          name: stop.name,
          order: stop.order,
        }
        if (stop.arrivalAt) stopData.arrivalAt = stop.arrivalAt
        if (stop.departureAt) stopData.departureAt = stop.departureAt
        if (stop.stayDuration) stopData.stayDuration = stop.stayDuration
        if (stop.notes) stopData.notes = stop.notes
        if (stop.modeToNext) stopData.modeToNext = stop.modeToNext
        batch.set(stopRef, stopData)
      }

      await batch.commit()
      return { ok: true, source: 'live', tripId: tripRef.id }
    } catch (error) {
      const code = firebaseErrorCode(error)
      if (code === 'permission-denied') {
        return {
          ok: false,
          code: 'permission-denied',
          message: 'You do not have permission to create this trip. Try signing in again.',
        }
      }
      if (code === 'unauthenticated') {
        return {
          ok: false,
          code: 'unauthenticated',
          message: 'Your sign-in session expired. Please log in again.',
        }
      }
      return {
        ok: false,
        code: 'unknown',
        message: error instanceof Error ? error.message : 'The trip could not be saved. Please try again.',
      }
    }
  },
  async updateTripDetails(tripId, input, expectedVersion) {
    const user = getFirebaseAuth()?.currentUser
    const db = getFirestoreDb()
    if (!user || !db) return { ok: false, code: 'not-configured', message: 'Sign in before editing this trip.' }

    const ordered = [...input.stops].sort((a, b) => a.order - b.order)
    if (
      ordered.length < 2 ||
      ordered.some((stop, index) =>
        !stop.id.trim() ||
        !stop.name.trim() ||
        !Number.isInteger(stop.order) ||
        stop.order !== index ||
        (stop.arrivalAt && stop.departureAt && stop.departureAt < stop.arrivalAt)
      ) ||
      new Set(ordered.map((stop) => stop.id)).size !== ordered.length ||
      ordered[0]?.name.trim() !== input.origin.trim() ||
      ordered[ordered.length - 1]?.name.trim() !== input.destination.trim() ||
      input.name.trim().length < 2 ||
      !input.startDate ||
      !input.endDate ||
      input.endDate < input.startDate
    ) {
      return { ok: false, code: 'invalid', message: 'Check the trip name, dates and route endpoints before saving.' }
    }

    try {
      await runTransaction(db, async (transaction) => {
        const tripRef = doc(db, 'trips', tripId)
        const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
        const [tripSnap, memberSnap] = await Promise.all([
          transaction.get(tripRef),
          transaction.get(memberRef),
        ])
        if (!tripSnap.exists()) throw new Error('TRIP_NOT_FOUND')
        if (!memberSnap.exists() || memberSnap.data().status !== 'joined') throw new Error('TRIP_NOT_MEMBER')
        if (memberSnap.data().role !== 'admin') throw new Error('TRIP_NOT_ADMIN')

        const current = tripSnap.data()
        if (current.status !== 'active') throw new Error('TRIP_CLOSED')
        const revision = current.updatedAt
        if (!revision || typeof revision.toMillis !== 'function' || String(revision.toMillis()) !== expectedVersion) {
          throw new Error('TRIP_CONFLICT')
        }
        if (input.baseCurrency.trim().toUpperCase() !== current.baseCurrency) throw new Error('TRIP_CURRENCY_LOCKED')

        transaction.set(
          doc(db, 'trips', tripId, 'stops', ordered[0]!.id),
          toStopDocument(ordered[0]!, 0),
        )
        transaction.set(
          doc(db, 'trips', tripId, 'stops', ordered[ordered.length - 1]!.id),
          toStopDocument(ordered[ordered.length - 1]!, ordered.length - 1),
        )
        transaction.update(tripRef, {
          name: input.name.trim(),
          origin: input.origin.trim(),
          destination: input.destination.trim(),
          startDate: input.startDate,
          endDate: input.endDate,
          baseCurrency: current.baseCurrency,
          description: input.description?.trim() ?? '',
          cover: input.cover ?? current.cover ?? null,
          route: ordered.map((stop) => stop.name.trim()),
          updatedAt: serverTimestamp(),
        })
      })
      return { ok: true }
    } catch (error) {
      return mapTripMutationError(error, 'Trip details could not be saved.')
    }
  },

  async saveItinerary(tripId, stops, expectedVersion) {
    const user = getFirebaseAuth()?.currentUser
    const db = getFirestoreDb()
    if (!user || !db) return { ok: false, code: 'not-configured', message: 'Sign in before editing the itinerary.' }
    const ordered = [...stops].sort((a, b) => a.order - b.order)
    const ids = ordered.map((stop) => stop.id)
    if (
      ordered.length < 2 ||
      ordered.some((stop) => !stop.id.trim() || !stop.name.trim() || !Number.isFinite(stop.order) || stop.order < 0 ||
        (stop.arrivalAt && stop.departureAt && stop.departureAt < stop.arrivalAt)) ||
      new Set(ids).size !== ids.length
    ) {
      return { ok: false, code: 'invalid', message: 'Check the stop names, order and arrival/departure times.' }
    }
    try {
      const stopsCollection = collection(db, 'trips', tripId, 'stops')
      const currentStops = await getDocsFromServer(stopsCollection)
      const currentStopIds = currentStops.docs.map((item) => item.id)
      const currentStopRefs = currentStopIds.map((id) => doc(db, 'trips', tripId, 'stops', id))
      await runTransaction(db, async (transaction) => {
        const tripRef = doc(db, 'trips', tripId)
        const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
        const [tripSnap, memberSnap, ...stopSnaps] = await Promise.all([
          transaction.get(tripRef),
          transaction.get(memberRef),
          ...currentStopRefs.map((ref) => transaction.get(ref)),
        ])
        if (!tripSnap.exists()) throw new Error('TRIP_NOT_FOUND')
        if (!memberSnap.exists() || memberSnap.data().status !== 'joined') throw new Error('TRIP_NOT_MEMBER')
        if (memberSnap.data().role !== 'admin') throw new Error('TRIP_NOT_ADMIN')
        const trip = tripSnap.data()
        if (trip.status !== 'active') throw new Error('TRIP_CLOSED')
        const revision = trip.updatedAt
        if (!revision || typeof revision.toMillis !== 'function' || revision.toMillis().toString() !== expectedVersion) {
          throw new Error('TRIP_CONFLICT')
        }
        if (stopSnaps.some((snapshot) => !snapshot.exists())) throw new Error('TRIP_CONFLICT')
        const desiredIds = new Set(ids)
        for (let index = 0; index < currentStopRefs.length; index++) {
          if (!desiredIds.has(currentStopIds[index]!)) transaction.delete(currentStopRefs[index]!)
        }
        for (let index = 0; index < ordered.length; index++) {
          transaction.set(
            doc(db, 'trips', tripId, 'stops', ordered[index]!.id),
            toStopDocument(ordered[index]!, index),
          )
        }
        transaction.update(tripRef, {
          origin: ordered[0]!.name.trim(),
          destination: ordered[ordered.length - 1]!.name.trim(),
          route: ordered.map((stop) => stop.name.trim()),
          updatedAt: serverTimestamp(),
        })
      })
      return { ok: true }
    } catch (error) {
      return mapTripMutationError(error, 'The itinerary could not be saved.')
    }
  },

  async setTripClosed(tripId, closed) {
    const user = getFirebaseAuth()?.currentUser
    const db = getFirestoreDb()
    if (!user || !db) return { ok: false, code: 'not-configured', message: 'Sign in before changing trip status.' }
    try {
      await runTransaction(db, async (transaction) => {
        const tripRef = doc(db, 'trips', tripId)
        const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
        const [tripSnap, memberSnap] = await Promise.all([transaction.get(tripRef), transaction.get(memberRef)])
        if (!tripSnap.exists()) throw new Error('TRIP_NOT_FOUND')
        if (!memberSnap.exists() || memberSnap.data().status !== 'joined') throw new Error('TRIP_NOT_MEMBER')
        if (memberSnap.data().role !== 'admin') throw new Error('TRIP_NOT_ADMIN')
        const trip = tripSnap.data()
        if ((trip.status === 'closed') === closed) return
        transaction.update(tripRef, {
          status: closed ? 'closed' : 'active',
          closedAt: closed ? serverTimestamp() : null,
          updatedAt: serverTimestamp(),
        })
      })
      return { ok: true }
    } catch (error) {
      return mapTripMutationError(error, 'Trip status could not be changed.')
    }
  },

}

export const tripService: TripService = tripServiceImplementation
