import { groupActivityByDay, toActivityItem, type ActivityDayGroup, type ActivityItemView } from '@/lib/dashboard/activity'
import { summarizeBalances, type CurrencyBalanceSummary } from '@/lib/dashboard/balances'
import { formatLongDate, toDateKey } from '@/lib/dashboard/dates'
import { selectFeaturedTrip, sortTrips, toTripCardView, type TripCardView } from '@/lib/dashboard/trips'
import { buildDemoDashboard, buildDemoFirstTimeDashboard } from '@/lib/demo/dashboard-fixtures'
import type { DashboardData, DashboardUser } from '@/lib/types/dashboard'

export type DemoScenario = 'trips' | 'first-time'

/**
 * Data access for the home dashboard. Firebase is not connected yet, so this
 * serves clearly labelled demo fixtures. The Firestore implementation will
 * read the signed-in user's memberships, activity and per-trip balances and
 * return the same `DashboardData` shape.
 */
export async function getDashboardData(scenario: DemoScenario, now: Date): Promise<DashboardData> {
  return scenario === 'first-time' ? buildDemoFirstTimeDashboard() : buildDemoDashboard(now)
}

export interface DashboardView {
  source: DashboardData['source']
  user: DashboardUser
  todayLabel: string
  hasTrips: boolean
  featured?: TripCardView
  journeys: TripCardView[]
  allJourneys: TripCardView[]
  activity: ActivityDayGroup[]
  notifications: ActivityItemView[]
  balances: CurrencyBalanceSummary[] | null
}

/**
 * Builds a clean shell view for the live authenticated Home route without
 * injecting demo user names, fictional trips, or demo notifications.
 */
export function buildLiveShellView(now: Date): DashboardView {
  return {
    source: 'live',
    user: {
      id: '',
      displayName: 'Account',
      firstName: '',
      email: '',
    },
    todayLabel: formatLongDate(now),
    hasTrips: false,
    journeys: [],
    allJourneys: [],
    activity: [],
    notifications: [],
    balances: [],
  }
}

export function buildDashboardView(data: DashboardData, now: Date): DashboardView {
  const today = toDateKey(now)
  const featuredTrip = selectFeaturedTrip(data.trips, today)
  const sortedTrips = sortTrips(data.trips, today).map((trip) => toTripCardView(trip, today))
  const readAt = data.notificationsReadAt

  return {
    source: data.source,
    user: data.user,
    todayLabel: formatLongDate(now),
    hasTrips: data.trips.length > 0,
    featured: featuredTrip ? toTripCardView(featuredTrip, today) : undefined,
    journeys: sortedTrips.filter((trip) => trip.id !== featuredTrip?.id),
    allJourneys: sortedTrips,
    activity: groupActivityByDay(data.activity, data.user.id, now),
    notifications: data.activity
      .filter((event) => !readAt || event.occurredAt > readAt)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((event) => toActivityItem(event, data.user.id, now)),
    balances: data.balances ? summarizeBalances(data.balances) : null,
  }
}
