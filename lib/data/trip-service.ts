import { siteConfig } from '@/lib/site-config'
import { saveDemoTrip } from '@/lib/demo/trip-storage'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { CreateTripInput } from '@/lib/types/trip'

export type JoinTripResult =
  | { ok: true; tripId: string }
  | { ok: false; code: 'not-configured' | 'not-found' | 'already-member' | 'unknown'; message: string }

export type CreateTripResult =
  | { ok: true; source: 'demo' | 'live'; tripId: string }
  | { ok: false; code: 'not-configured' | 'unknown'; message: string }

/**
 * Contract for trip membership and creation writes. The Firestore implementation
 * will persist trips/{tripId}, /stops, /members, and /invites for the signed-in user.
 */
export interface TripService {
  joinByInviteCode(code: string): Promise<JoinTripResult>
  createTrip(input: CreateTripInput, creator: DashboardUser): Promise<CreateTripResult>
}

const unconfiguredTripService: TripService = {
  joinByInviteCode: async () => ({
    ok: false,
    code: 'not-configured',
    message:
      'That code looks right, but joining trips isn’t switched on yet. Nothing was saved — this works once the trip database is connected.',
  }),
  createTrip: async (input, creator) => {
    if (!siteConfig.demoPreviewMode) {
      return {
        ok: false,
        code: 'not-configured',
        message: 'Trip creation isn’t connected to the database yet. Nothing was saved.',
      }
    }

    try {
      const record = saveDemoTrip(input, creator)
      return { ok: true, source: 'demo', tripId: record.id }
    } catch (error) {
      return {
        ok: false,
        code: 'unknown',
        message:
          error instanceof Error
            ? error.message
            : 'The demo trip could not be saved in this browser. Please try again.',
      }
    }
  },
}

export const tripService: TripService = unconfiguredTripService
