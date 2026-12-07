import type { DashboardUser } from '@/lib/types/dashboard'
import type { CreateTripInput } from '@/lib/types/trip'

const STORAGE_KEY = 'tripsplit:demo-trips:v1'

export interface StoredDemoTrip {
  id: string
  createdAt: string
  createdBy: Pick<DashboardUser, 'id' | 'displayName' | 'email'>
  trip: CreateTripInput
}

function isStoredDemoTrip(value: unknown): value is StoredDemoTrip {
  if (!value || typeof value !== 'object') return false

  const candidate = value as Partial<StoredDemoTrip>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.createdAt === 'string' &&
    !!candidate.createdBy &&
    !!candidate.trip &&
    typeof candidate.trip.name === 'string' &&
    Array.isArray(candidate.trip.stops)
  )
}

/**
 * Demo trips are stored only in this browser. This is intentionally separate
 * from the future Firestore repository and must never be used for live trips.
 */
export function listStoredDemoTrips(): StoredDemoTrip[] {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isStoredDemoTrip) : []
  } catch {
    return []
  }
}

export function saveDemoTrip(
  trip: CreateTripInput,
  creator: DashboardUser,
): StoredDemoTrip {
  if (typeof window === 'undefined') {
    throw new Error('Demo trips can only be saved in a browser.')
  }

  const id = `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const record: StoredDemoTrip = {
    id,
    createdAt: new Date().toISOString(),
    createdBy: {
      id: creator.id,
      displayName: creator.displayName,
      email: creator.email,
    },
    trip,
  }

  const existing = listStoredDemoTrips()
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([record, ...existing]))
  } catch {
    throw new Error(
      'This browser could not save the demo trip. Check available site storage and try again.',
    )
  }

  return record
}

export function getStoredDemoTrip(tripId: string): StoredDemoTrip | undefined {
  return listStoredDemoTrips().find((record) => record.id === tripId)
}
