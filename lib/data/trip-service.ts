import { siteConfig } from '@/lib/site-config'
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
  createTrip(input: CreateTripInput): Promise<CreateTripResult>
}

function toDemoSlug(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36)
  return `demo-${slug || 'new-trip'}`
}

const unconfiguredTripService: TripService = {
  joinByInviteCode: async () => ({
    ok: false,
    code: 'not-configured',
    message:
      'That code looks right, but joining trips isn’t switched on yet. Nothing was saved — this works once the trip database is connected.',
  }),
  createTrip: async (input) => {
    if (siteConfig.demoPreviewMode) {
      return {
        ok: true,
        source: 'demo',
        tripId: toDemoSlug(input.name),
      }
    }
    return {
      ok: false,
      code: 'not-configured',
      message: 'Trip creation isn’t connected to the database yet. Nothing was saved.',
    }
  },
}

export const tripService: TripService = unconfiguredTripService
