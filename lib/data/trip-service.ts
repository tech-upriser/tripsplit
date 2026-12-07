import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore'

import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'
import { siteConfig } from '@/lib/site-config'
import { saveDemoTrip } from '@/lib/demo/trip-storage'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { CreateTripInput } from '@/lib/types/trip'

export type JoinTripResult =
  | { ok: true; tripId: string }
  | { ok: false; code: 'not-configured' | 'not-found' | 'already-member' | 'unknown'; message: string }

export type CreateTripResult =
  | { ok: true; source: 'demo' | 'live'; tripId: string }
  | { ok: false; code: 'not-configured' | 'permission-denied' | 'unauthenticated' | 'unknown'; message: string }

export interface TripService {
  joinByInviteCode(code: string): Promise<JoinTripResult>
  createTrip(input: CreateTripInput, creator: DashboardUser): Promise<CreateTripResult>
}

function firebaseErrorCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
}

const tripServiceImplementation: TripService = {
  joinByInviteCode: async () => ({
    ok: false,
    code: 'not-configured',
    message:
      'Joining a trip is the next milestone. No membership was created and no data was changed.',
  }),

  async createTrip(input, creator) {
    const auth = getFirebaseAuth()
    const signedInUser = auth?.currentUser

    // Keep the labelled local preview available for unauthenticated visitors.
    // Authenticated users always create a real Firestore trip.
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
      const batch = writeBatch(db)
      const orderedStops = [...input.stops].sort((a, b) => a.order - b.order)
      const route = orderedStops.map((stop) => stop.name)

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
