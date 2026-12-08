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
  if (trip.status === 'closed') return 'completed'
  if (daysBetween(today, trip.startDate) > 0) {
    return trip.itineraryStatus === 'draft' ? 'planning' : 'upcoming'
  }
  if (daysBetween(today, trip.endDate) >= 0) return 'in-progress'
  return 'completed'
}

/** Returns true when the given user has not left (and is not merely pending-invite) on this trip. */
export function isUserActivelyParticipating(trip: TripSummary, userId?: string): boolean {
  if (!userId) return true
  const membership = trip.members.find((member) => member.userId === userId || member.memberId === userId)
  if (!membership) return true
  return membership.status !== 'left' && membership.status !== 'pending-invite'
}

/** Members who are actively on (or scheduled to join) the trip — former members and pending invitees are excluded. */
function activeMembers(trip: TripSummary, today: DateKey) {
  return trip.members.filter((member) => {
    if (member.status === 'left' || member.status === 'pending-invite') return false
    if (member.status === 'joined') return true
    return !member.leftOn || daysBetween(today, member.leftOn) >= 0
  })
}

export function toTripCardView(trip: TripSummary, today: DateKey): TripCardView {
  const phase = tripPhase(trip, today)
  const hasExplicitStatus = trip.members.some((member) => member.status !== undefined)
  const displayedMembers =
    phase === 'completed' && !hasExplicitStatus
      ? trip.members
      : activeMembers(trip, today)

  const totalDays = Math.max(1, daysBetween(trip.startDate, trip.endDate) + 1)
  const currentDay = Math.min(totalDays, Math.max(1, daysBetween(trip.startDate, today) + 1))

  return {
    id: trip.id,
    href: `/trips/${encodeURIComponent(trip.id)}`,
    name: trip.name,
    destination: trip.destination,
    route: trip.route,
    cover: trip.cover,
    phase,
    dateLabel: formatDateRange(trip.startDate, trip.endDate, today),
    memberNames: displayedMembers.map((member) => member.name),
    travellerCount:
      trip.members.length > 0 ? displayedMembers.length : Math.max(0, trip.memberCount ?? 0),
    progress:
      phase === 'in-progress'
        ? {
            day: currentDay,
            totalDays,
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

/** Active trips first (nearest end date), then soonest departures, then most recent memories. */
export function sortTrips(trips: TripSummary[], today: DateKey) {
  return [...trips].sort((a, b) => {
    const phaseA = tripPhase(a, today)
    const phaseB = tripPhase(b, today)
    const phaseDiff = PHASE_ORDER[phaseA] - PHASE_ORDER[phaseB]
    if (phaseDiff !== 0) return phaseDiff
    if (phaseA === 'in-progress') {
      return a.endDate.localeCompare(b.endDate) || a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name)
    }
    if (phaseA === 'completed') {
      return b.endDate.localeCompare(a.endDate) || a.name.localeCompare(b.name)
    }
    return a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate) || a.name.localeCompare(b.name)
  })
}

/** The trip in progress, otherwise the nearest upcoming or planned trip. */
export function selectFeaturedTrip(trips: TripSummary[], today: DateKey, currentUserId?: string) {
  const candidates = sortTrips(trips, today).filter(
    (trip) => tripPhase(trip, today) !== 'completed' && isUserActivelyParticipating(trip, currentUserId),
  )
  return candidates[0]
}

export interface HomeJourneysSelection {
  /** All currently in-progress trips, or the nearest upcoming/planned trip when none are underway. */
  featured: TripCardView[]
  /** Remaining upcoming/planned trips not already shown in `featured`. */
  upcoming: TripCardView[]
  /** All trips in standard display order. */
  allJourneys: TripCardView[]
  hasInProgress: boolean
}

/**
 * Classifies trips for the Home dashboard:
 * - Every currently in-progress trip the user actively participates in is featured.
 * - Upcoming & planned trips appear below without duplication.
 * - When no trip is in progress, the nearest upcoming/planned trip is featured and the rest appear below.
 * - Closed, completed, and former-member trips never appear in featured or upcoming sections.
 */
export function selectHomeJourneys(
  trips: TripSummary[],
  today: DateKey,
  currentUserId?: string,
): HomeJourneysSelection {
  const sorted = sortTrips(trips, today)
  const allJourneys = sorted.map((trip) => toTripCardView(trip, today))

  const inProgress: TripCardView[] = []
  const upcoming: TripCardView[] = []

  for (let index = 0; index < sorted.length; index += 1) {
    const trip = sorted[index]!
    const card = allJourneys[index]!
    if (!isUserActivelyParticipating(trip, currentUserId)) continue

    if (card.phase === 'in-progress') {
      inProgress.push(card)
    } else if (card.phase === 'upcoming' || card.phase === 'planning') {
      upcoming.push(card)
    }
  }

  if (inProgress.length > 0) {
    return {
      featured: inProgress,
      upcoming,
      allJourneys,
      hasInProgress: true,
    }
  }

  if (upcoming.length > 0) {
    return {
      featured: [upcoming[0]!],
      upcoming: upcoming.slice(1),
      allJourneys,
      hasInProgress: false,
    }
  }

  return {
    featured: [],
    upcoming: [],
    allJourneys,
    hasInProgress: false,
  }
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
