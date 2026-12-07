import {
  arrayUnion,
  collection,
  doc,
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

export interface TripService {
  joinByInviteCode(code: string): Promise<JoinTripResult>
  createTrip(input: CreateTripInput, creator: DashboardUser): Promise<CreateTripResult>
  ensureInviteCode(tripId: string): Promise<EnsureInviteCodeResult>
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

const tripServiceImplementation: TripService = {
  async ensureInviteCode(tripId) {
    const user = getFirebaseAuth()?.currentUser
    const db = getFirestoreDb()
    if (!user || !db) {
      return {
        ok: false,
        code: 'not-configured',
        message: 'Sign in and configure Firebase before generating a trip invitation.',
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
        const existingMemberIds = Array.isArray(trip.memberIds) ? trip.memberIds : [trip.createdBy]
        const memberIds = existingMemberIds.includes(user.uid)
          ? existingMemberIds
          : [...existingMemberIds, user.uid]

        transaction.update(tripRef, {
          inviteCode,
          memberIds,
          memberCount: typeof trip.memberCount === 'number' ? trip.memberCount : memberIds.length,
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
          message: 'Firestore denied invitation creation. Deploy the latest firestore.rules file and try again.',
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
        message: 'Cloud Firestore is not configured in this browser.',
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
        const [tripSnapshot, memberSnapshot] = await Promise.all([
          transaction.get(tripRef),
          transaction.get(memberRef),
        ])

        if (!tripSnapshot.exists() || tripSnapshot.data().status !== 'active') {
          return {
            ok: false as const,
            code: 'not-found' as const,
            message: 'This trip is no longer available to join.',
          }
        }

        if (memberSnapshot.exists()) {
          return {
            ok: false as const,
            code: 'already-member' as const,
            message: 'You are already a member of this trip.',
          }
        }

        const displayName =
          user.displayName?.trim() ||
          user.email?.split('@')[0]?.replace(/[._-]+/g, ' ') ||
          'TripSplit traveller'

        transaction.set(memberRef, {
          userId: user.uid,
          name: displayName,
          email: user.email?.trim().toLowerCase() ?? '',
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
          message: 'Firestore denied this join request. Deploy the latest firestore.rules file and try again.',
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
          message: error instanceof Error ? error.message : 'The demo trip could not be saved in this browser.',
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
        message: 'Cloud Firestore is not configured. Check your Firebase web app settings.',
      }
    }

    try {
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
        plannedInviteEmails: input.inviteEmails,
        inviteCode,
        memberIds: [signedInUser.uid],
        createdBy: signedInUser.uid,
        createdByName: creator.displayName,
        createdByEmail: signedInUser.email ?? creator.email,
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      batch.set(memberRef, {
        userId: signedInUser.uid,
        name: creator.displayName,
        email: signedInUser.email ?? creator.email,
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
          message: 'Firestore denied this trip creation. Deploy the latest firestore.rules file and try again.',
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
}

export const tripService: TripService = tripServiceImplementation
