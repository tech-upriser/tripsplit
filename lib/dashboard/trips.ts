import { daysBetween, formatDateRange } from '@/lib/dashboard/dates'
import type { DateKey, TripPhase, TripSummary } from '@/lib/types/dashboard'

export type JourneyFilter = 'all' | 'upcoming' | 'in-progress' | 'past'

export const JOURNEY_FILTERS: { value: JourneyFilter; label: string }[] = [
  { value: 'all', label: 'All trips' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'past', label: 'Past' },
]

export const PHASE_LABELS: Record<TripPhase, string> = {
  planning: 'Planning',
  upcoming: 'Upcoming',
  'in-progress': 'In progress',
  completed: 'Completed',
}

export interface TripCardView {
  id: string
  href: string
  name: string
  destination: string
  route: string[]
  cover: { src: string; alt: string }
  phase: TripPhase
  dateLabel: string
  memberNames: string[]
  travellerCount: number
  /** Only for trips in progress. */
  progress?: { day: number; totalDays: number }
  /** Days until departure, for planning/upcoming trips. */
  startsInDays?: number
}

export function tripPhase(trip: TripSummary, today: DateKey): TripPhase {
  if (daysBetween(today, trip.startDate) > 0) {
    return trip.itineraryStatus === 'draft' ? 'planning' : 'upcoming'
  }
  if (daysBetween(today, trip.endDate) >= 0) return 'in-progress'
  return 'completed'
}

/** Members who are still on (or will join) the trip — early leavers are excluded. */
function activeMembers(trip: TripSummary, today: DateKey) {
  return trip.members.filter((member) => !member.leftOn || daysBetween(today, member.leftOn) >= 0)
}

export function toTripCardView(trip: TripSummary, today: DateKey): TripCardView {
  const phase = tripPhase(trip, today)
  const members = phase === 'completed' ? trip.members : activeMembers(trip, today)

  return {
    id: trip.id,
    href: `/trips/${encodeURIComponent(trip.id)}`,
    name: trip.name,
    destination: trip.destination,
    route: trip.route,
    cover: trip.cover,
    phase,
    dateLabel: formatDateRange(trip.startDate, trip.endDate, today),
    memberNames: members.map((member) => member.name),
    travellerCount: trip.memberCount ?? members.length,
    progress:
      phase === 'in-progress'
        ? {
            day: daysBetween(trip.startDate, today) + 1,
            totalDays: daysBetween(trip.startDate, trip.endDate) + 1,
          }
        : undefined,
    startsInDays:
      phase === 'planning' || phase === 'upcoming' ? daysBetween(today, trip.startDate) : undefined,
  }
}

const PHASE_ORDER: Record<TripPhase, number> = {
  'in-progress': 0,
  upcoming: 1,
  planning: 1,
  completed: 2,
}

/** Active trips first, then the soonest departures, then the most recent memories. */
export function sortTrips(trips: TripSummary[], today: DateKey) {
  return [...trips].sort((a, b) => {
    const phaseDiff = PHASE_ORDER[tripPhase(a, today)] - PHASE_ORDER[tripPhase(b, today)]
    if (phaseDiff !== 0) return phaseDiff
    if (tripPhase(a, today) === 'completed') return b.endDate.localeCompare(a.endDate)
    return a.startDate.localeCompare(b.startDate)
  })
}

/** The trip in progress, otherwise the nearest upcoming or planned trip. */
export function selectFeaturedTrip(trips: TripSummary[], today: DateKey) {
  const candidates = sortTrips(trips, today).filter((trip) => tripPhase(trip, today) !== 'completed')
  return candidates[0]
}

export function matchesFilter(phase: TripPhase, filter: JourneyFilter) {
  switch (filter) {
    case 'all':
      return true
    case 'upcoming':
      return phase === 'upcoming' || phase === 'planning'
    case 'in-progress':
      return phase === 'in-progress'
    case 'past':
      return phase === 'completed'
  }
}
