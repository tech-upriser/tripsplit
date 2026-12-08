import type { TravelMode } from '@/lib/types/trip'

/**
 * Shapes the authenticated home dashboard reads. They mirror what the
 * Firestore-backed repository will return: users/{uid}, the trips the user
 * is a member of, their activity streams and per-trip net balances.
 */

/** Calendar dates are stored as `YYYY-MM-DD` keys in the trip's time zone. */
export type DateKey = string

export type TripPhase = 'planning' | 'upcoming' | 'in-progress' | 'completed'

export interface DashboardUser {
  id: string
  displayName: string
  firstName: string
  email: string
}

export interface TripMembership {
  /** Member document ID referenced by expenses and settlements (`trips/{tripId}/members/{id}`). */
  memberId?: string
  userId: string
  name: string
  role?: 'admin' | 'member'
  status?: 'joined' | 'left' | 'pending-invite'
  /** Set when the member joined after the trip started. */
  joinedOn?: DateKey
  /** Set when the member left before the trip ended. */
  leftOn?: DateKey
}

export interface TripSummary {
  id: string
  name: string
  origin?: string
  destination: string
  startDate: DateKey
  endDate: DateKey
  baseCurrency?: string
  /** Firestore lifecycle status (`active` or `closed`). */
  status?: 'active' | 'closed'
  /** Ordered stop names, origin first. */
  route: string[]
  cover: { src: string; alt: string }
  members: TripMembership[]
  /** Total joined members, when available from Firestore. */
  memberCount?: number
  /** Draft itineraries are still being planned by the group. */
  itineraryStatus: 'draft' | 'confirmed'
}

interface ActivityBase {
  id: string
  tripId: string
  tripName: string
  actor: { id: string; name: string }
  /** ISO timestamp. */
  occurredAt: string
}

export type ActivityEvent = ActivityBase &
  (
    | { kind: 'expense-added'; label: string; amountMinor: number; currency: string }
    | { kind: 'member-joined' }
    | { kind: 'member-left' }
    | { kind: 'stop-added'; stopName: string }
    | { kind: 'segment-updated'; from: string; to: string; mode: TravelMode }
    | { kind: 'settlement-recorded'; toName: string; amountMinor: number; currency: string }
  )

/** Net unsettled balance for the current user on one trip. Positive = owed to them. */
export interface TripBalance {
  tripId: string
  tripName: string
  currency: string
  netMinor: number
}

/** Surfaces trips whose ledger contains invalid or incomplete entries so totals never silently mislead. */
export interface TripLedgerIssue {
  tripId: string
  tripName: string
  issueCount: number
}

export interface DashboardData {
  /** `demo` marks preview fixtures; never present them as real records. */
  source: 'demo' | 'live'
  user: DashboardUser
  trips: TripSummary[]
  activity: ActivityEvent[]
  /** `null` when balances could not be loaded. */
  balances: TripBalance[] | null
  ledgerIssues?: TripLedgerIssue[]
  notificationsReadAt?: string
}
