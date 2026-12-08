import {
  Timestamp,
  collection,
  onSnapshot,
  query,
  where,
  type Firestore,
} from 'firebase/firestore'

import { summarizeBalances, type CurrencyBalanceSummary } from '@/lib/dashboard/balances'
import { APP_TIME_ZONE, toDateKey } from '@/lib/dashboard/dates'
import {
  subscribeToTripExpenses,
  subscribeToTripSettlements,
} from '@/lib/data/expense-repository'
import { getFirestoreDb } from '@/lib/firebase/client'
import { computeTripBalances, isIsoDate } from '@/lib/trips/balances'
import { buildTripReport } from '@/lib/trips/report'
import type {
  ActivityEvent,
  DateKey,
  TripBalance,
  TripLedgerIssue,
  TripMembership,
  TripSummary,
} from '@/lib/types/dashboard'
import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'
import type { MemberRole, TripMemberStatus } from '@/lib/types/trip'

/** Safe default fallback cover — never uses the Rajasthan demo trip photo. */
export const DEFAULT_TRIP_COVER_SRC = '/images/empty-journal.png'

export interface RawTripRecord {
  id: string
  name: string
  origin: string
  destination: string
  startDate: DateKey
  endDate: DateKey
  baseCurrency: string
  status: 'active' | 'closed'
  itineraryStatus: 'draft' | 'confirmed'
  route: string[]
  cover: { src: string; alt: string }
  memberCount?: number
  memberIds: string[]
  createdBy: string
}

export interface RawTripMember {
  /** Firestore document ID (`trips/{tripId}/members/{id}`), referenced by expenses and settlements. */
  id: string
  /** Authenticated Firebase UID stored on the membership record. */
  userId: string
  name: string
  role: MemberRole
  status: TripMemberStatus
  joinedAt?: string
  leftAt?: string
  joinedOn?: DateKey
  leftOn?: DateKey
}

export interface RawTripStop {
  id: string
  name: string
  order: number
}

export interface TripLedgerSnapshot {
  tripId: string
  tripName: string
  currency: string
  members: readonly RawTripMember[]
  expenses: readonly TripExpense[]
  settlements: readonly TripSettlement[]
}

export interface ComputedDashboardBalances {
  tripBalances: TripBalance[]
  summaries: CurrencyBalanceSummary[]
  ledgerIssues: TripLedgerIssue[]
  hasUnreconciledCorruption: boolean
}

export interface LiveDashboardSnapshot {
  loading: boolean
  trips: TripSummary[]
  balances: CurrencyBalanceSummary[] | null
  ledgerIssues: TripLedgerIssue[]
  activity?: ActivityEvent[]
  error: string | null
  balancesError: string | null
}

type Unsubscribe = () => void

export interface LiveDashboardSubscriptionSource {
  subscribeOwnerTrips: (
    userUid: string,
    onNext: (trips: RawTripRecord[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
  subscribeMemberTrips: (
    userUid: string,
    onNext: (trips: RawTripRecord[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
  subscribeTripMembers: (
    tripId: string,
    onNext: (members: RawTripMember[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
  subscribeTripStops: (
    tripId: string,
    onNext: (stops: RawTripStop[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
  subscribeTripExpenses: (
    tripId: string,
    onNext: (expenses: TripExpense[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
  subscribeTripSettlements: (
    tripId: string,
    onNext: (settlements: TripSettlement[]) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe
}

function asIsoTimestamp(value: unknown): string | undefined {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    const date = (value as { toDate: () => Date }).toDate()
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
  }
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) {
    return new Date(value).toISOString()
  }
  return undefined
}

function isoToDateKey(iso?: string): DateKey | undefined {
  if (!iso) return undefined
  const parsed = new Date(iso)
  if (!Number.isFinite(parsed.getTime())) return undefined
  return toDateKey(parsed, APP_TIME_ZONE)
}

/** Validates image paths/URLs before passing them to Next.js `<Image>`. */
export function isValidCoverSrc(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || /\s/.test(trimmed)) return false

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..')
  }

  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** Resolves a trip cover image with safe validation and a neutral non-Rajasthan fallback. */
export function resolveTripCover(
  rawCover: unknown,
  destination: string,
  name: string,
): { src: string; alt: string } {
  const fallbackAlt = `${(destination || name || 'Trip').trim()} travel cover`
  if (rawCover && typeof rawCover === 'object') {
    const candidate = rawCover as { src?: unknown; alt?: unknown }
    if (isValidCoverSrc(candidate.src)) {
      const alt =
        typeof candidate.alt === 'string' && candidate.alt.trim()
          ? candidate.alt.trim()
          : fallbackAlt
      return { src: candidate.src.trim(), alt }
    }
  }
  return { src: DEFAULT_TRIP_COVER_SRC, alt: fallbackAlt }
}

/**
 * Resolves the ordered route stop names:
 * 1. Prefers the `stops` subcollection ordered by numeric `order`.
 * 2. Falls back to legacy `trip.route` array.
 * 3. Ensures `origin` appears first and `destination` appears last.
 */
export function resolveTripRoute(
  stops: readonly RawTripStop[],
  fallbackRoute: unknown,
  origin: string,
  destination: string,
): string[] {
  const cleanOrigin = origin.trim()
  const cleanDestination = destination.trim()

  let names: string[] = []

  const validStops = stops
    .filter((stop) => typeof stop.name === 'string' && stop.name.trim().length > 0)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  if (validStops.length > 0) {
    names = validStops.map((stop) => stop.name.trim())
  } else if (Array.isArray(fallbackRoute)) {
    names = fallbackRoute
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
  }

  if (cleanOrigin) {
    if (names.length === 0) {
      names = [cleanOrigin]
    } else if (names[0]!.toLowerCase() !== cleanOrigin.toLowerCase()) {
      names = [cleanOrigin, ...names]
    }
  }

  if (cleanDestination) {
    if (names.length === 0) {
      names = [cleanDestination]
    } else if (names[names.length - 1]!.toLowerCase() !== cleanDestination.toLowerCase()) {
      names = [...names, cleanDestination]
    }
  }

  return names
}

/** Maps a raw Firestore `trips/{tripId}` document into a safe internal record. */
export function mapFirestoreTripDoc(
  id: string,
  data: Record<string, unknown>,
): RawTripRecord | null {
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  const origin = typeof data.origin === 'string' ? data.origin.trim() : ''
  const destination = typeof data.destination === 'string' ? data.destination.trim() : ''
  const startDate = typeof data.startDate === 'string' ? data.startDate.trim() : ''
  const endDate = typeof data.endDate === 'string' ? data.endDate.trim() : ''

  if (!name || !isIsoDate(startDate) || !isIsoDate(endDate)) return null

  const fallbackRoute = Array.isArray(data.route)
    ? data.route.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
    : []

  const memberIds = Array.isArray(data.memberIds)
    ? data.memberIds.filter((uid): uid is string => typeof uid === 'string' && uid.trim().length > 0)
    : []

  const createdBy = typeof data.createdBy === 'string' ? data.createdBy.trim() : ''
  const baseCurrency =
    typeof data.baseCurrency === 'string' && data.baseCurrency.trim()
      ? data.baseCurrency.trim().toUpperCase()
      : 'INR'

  const safeDestination = destination || fallbackRoute[fallbackRoute.length - 1] || name

  return {
    id,
    name,
    origin,
    destination: safeDestination,
    startDate,
    endDate,
    baseCurrency,
    status: data.status === 'closed' ? 'closed' : 'active',
    itineraryStatus: data.itineraryStatus === 'confirmed' ? 'confirmed' : 'draft',
    route: resolveTripRoute([], fallbackRoute, origin, safeDestination),
    cover: resolveTripCover(data.cover, safeDestination, name),
    memberCount:
      typeof data.memberCount === 'number' && Number.isFinite(data.memberCount) && data.memberCount >= 0
        ? data.memberCount
        : undefined,
    memberIds,
    createdBy,
  }
}

/** Maps a raw Firestore `trips/{tripId}/members/{memberId}` document. */
export function mapFirestoreMemberDoc(
  id: string,
  data: Record<string, unknown>,
): RawTripMember {
  const userId =
    typeof data.userId === 'string' && data.userId.trim()
      ? data.userId.trim()
      : id
  const name =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : 'Traveller'
  const role: MemberRole = data.role === 'admin' ? 'admin' : 'member'
  const status: TripMemberStatus =
    data.status === 'left'
      ? 'left'
      : data.status === 'pending-invite'
        ? 'pending-invite'
        : 'joined'
  const joinedAt = asIsoTimestamp(data.joinedAt)
  const leftAt = asIsoTimestamp(data.leftAt)

  return {
    id,
    userId,
    name,
    role,
    status,
    joinedAt,
    leftAt,
    joinedOn: isoToDateKey(joinedAt),
    leftOn: isoToDateKey(leftAt),
  }
}

/** Maps a raw Firestore `trips/{tripId}/stops/{stopId}` document. */
export function mapFirestoreStopDoc(
  id: string,
  data: Record<string, unknown>,
): RawTripStop | null {
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!name) return null
  const order =
    typeof data.order === 'number' && Number.isFinite(data.order)
      ? data.order
      : Number.MAX_SAFE_INTEGER
  return { id, name, order }
}

/**
 * Merges owner-created and member-joined query results, deduplicates by trip ID,
 * and excludes any record unrelated to `userUid`.
 */
export function mergeAndDeduplicateTrips(
  ownerTrips: readonly RawTripRecord[],
  memberTrips: readonly RawTripRecord[],
  userUid: string,
): RawTripRecord[] {
  const byId = new Map<string, RawTripRecord>()

  for (const trip of [...ownerTrips, ...memberTrips]) {
    if (trip.createdBy !== userUid && !trip.memberIds.includes(userUid)) continue
    byId.set(trip.id, trip)
  }

  return [...byId.values()]
}

/**
 * Resolves the signed-in user's member document ID for a trip.
 * Matches explicit `userId` field first, falling back to document `id`.
 */
export function resolveUserMemberId(
  members: readonly RawTripMember[],
  userUid: string,
): string | null {
  const byUserId = members.find((member) => member.userId === userUid)
  if (byUserId) return byUserId.id
  const byDocId = members.find((member) => member.id === userUid)
  return byDocId ? byDocId.id : null
}

/** Combines a trip document with its real members and stops subcollections into `TripSummary`. */
export function assembleTripSummary(
  trip: RawTripRecord,
  members: readonly RawTripMember[],
  stops: readonly RawTripStop[],
): TripSummary {
  const sortedMembers = [...members].sort((a, b) => {
    const timeA = a.joinedAt ?? ''
    const timeB = b.joinedAt ?? ''
    if (timeA !== timeB) {
      if (!timeA) return 1
      if (!timeB) return -1
      return timeA.localeCompare(timeB)
    }
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1
    return a.id.localeCompare(b.id)
  })

  const mappedMembers: TripMembership[] = sortedMembers.map((member) => ({
    memberId: member.id,
    userId: member.userId,
    name: member.name,
    role: member.role,
    status: member.status,
    joinedOn: member.joinedOn,
    leftOn: member.leftOn,
  }))

  const activeCount = mappedMembers.filter((member) => member.status === 'joined').length
  const route = resolveTripRoute(stops, trip.route, trip.origin, trip.destination)

  return {
    id: trip.id,
    name: trip.name,
    origin: trip.origin,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    baseCurrency: trip.baseCurrency,
    status: trip.status,
    route,
    cover: trip.cover,
    members: mappedMembers,
    memberCount: mappedMembers.length > 0 ? activeCount : trip.memberCount,
    itineraryStatus: trip.itineraryStatus,
  }
}

/**
 * Computes real outstanding financial balances for the signed-in user across ALL trips
 * (ongoing, upcoming, completed, closed, and trips where the user is a former member).
 *
 * Reuses `buildTripReport()` / `computeTripBalances()` and `summarizeBalances()`:
 * - Positive net -> Owed to you
 * - Negative net -> You owe
 * - Recorded settlements reduce balances; voided settlements are ignored
 * - Separate trips are never netted together
 * - Different currencies are never combined
 * - Invalid ledger entries are excluded and surfaced via `ledgerIssues`
 */
export function computeDashboardBalancesForUser(
  tripLedgers: readonly TripLedgerSnapshot[],
  userUid: string,
): ComputedDashboardBalances {
  const tripBalances: TripBalance[] = []
  const ledgerIssues: TripLedgerIssue[] = []
  let hasUnreconciledCorruption = false

  for (const ledger of tripLedgers) {
    const userMemberId = resolveUserMemberId(ledger.members, userUid)
    if (!userMemberId) continue

    const ledgerMembers = ledger.members.map((member) => ({ id: member.id }))
    const report = buildTripReport({
      currency: ledger.currency,
      members: ledgerMembers,
      expenses: ledger.expenses,
      settlements: ledger.settlements,
    })

    const summary = report.summary
    const issueCount = summary.expenseIssues.length + summary.settlementIssues.length
    if (issueCount > 0 || !summary.reconciled) {
      ledgerIssues.push({
        tripId: ledger.tripId,
        tripName: ledger.tripName,
        issueCount: Math.max(1, issueCount),
      })

      // Check whether the non-issue math itself failed to balance to zero (e.g. overflow).
      const validNetSum = summary.balances.reduce((acc, item) => acc + item.netMinor, 0)
      if (!Number.isSafeInteger(validNetSum) || validNetSum !== 0) {
        hasUnreconciledCorruption = true
        continue
      }
    }

    const userBalance = summary.balances.find((item) => item.memberId === userMemberId)
    if (!userBalance) continue

    // Verify consistency against computeTripBalances directly when needed.
    if (!Number.isSafeInteger(userBalance.netMinor)) {
      hasUnreconciledCorruption = true
      continue
    }

    tripBalances.push({
      tripId: ledger.tripId,
      tripName: ledger.tripName,
      currency: ledger.currency,
      netMinor: userBalance.netMinor,
    })
  }

  return {
    tripBalances,
    summaries: summarizeBalances(tripBalances),
    ledgerIssues,
    hasUnreconciledCorruption,
  }
}

/** Creates the production Firestore subscription source respecting existing security rules. */
export function createFirestoreDashboardSource(db: Firestore): LiveDashboardSubscriptionSource {
  return {
    subscribeOwnerTrips(userUid, onNext, onError) {
      const q = query(collection(db, 'trips'), where('createdBy', '==', userUid))
      return onSnapshot(
        q,
        (snapshot) => {
          const parsed: RawTripRecord[] = []
          for (const docSnap of snapshot.docs) {
            const mapped = mapFirestoreTripDoc(docSnap.id, docSnap.data())
            if (mapped) parsed.push(mapped)
          }
          onNext(parsed)
        },
        (error) => onError(error),
      )
    },

    subscribeMemberTrips(userUid, onNext, onError) {
      const q = query(collection(db, 'trips'), where('memberIds', 'array-contains', userUid))
      return onSnapshot(
        q,
        (snapshot) => {
          const parsed: RawTripRecord[] = []
          for (const docSnap of snapshot.docs) {
            const mapped = mapFirestoreTripDoc(docSnap.id, docSnap.data())
            if (mapped) parsed.push(mapped)
          }
          onNext(parsed)
        },
        (error) => onError(error),
      )
    },

    subscribeTripMembers(tripId, onNext, onError) {
      return onSnapshot(
        collection(db, 'trips', tripId, 'members'),
        (snapshot) => {
          onNext(snapshot.docs.map((docSnap) => mapFirestoreMemberDoc(docSnap.id, docSnap.data())))
        },
        (error) => onError(error),
      )
    },

    subscribeTripStops(tripId, onNext, onError) {
      return onSnapshot(
        collection(db, 'trips', tripId, 'stops'),
        (snapshot) => {
          const stops: RawTripStop[] = []
          for (const docSnap of snapshot.docs) {
            const mapped = mapFirestoreStopDoc(docSnap.id, docSnap.data())
            if (mapped) stops.push(mapped)
          }
          onNext(stops)
        },
        (error) => onError(error),
      )
    },

    subscribeTripExpenses(tripId, onNext, onError) {
      return subscribeToTripExpenses(tripId, onNext, onError)
    },

    subscribeTripSettlements(tripId, onNext, onError) {
      return subscribeToTripSettlements(tripId, onNext, onError)
    },
  }
}

interface TripSubState {
  trip: RawTripRecord
  members: RawTripMember[]
  stops: RawTripStop[]
  expenses: TripExpense[]
  settlements: TripSettlement[]
  membersLoaded: boolean
  stopsLoaded: boolean
  expensesLoaded: boolean
  settlementsLoaded: boolean
  membersError: boolean
  expensesError: boolean
  settlementsError: boolean
  unsubscribers: Unsubscribe[]
}

function buildLiveActivityEvents(entries: readonly TripSubState[], userUid: string): ActivityEvent[] {
  const events: ActivityEvent[] = []

  for (const entry of entries) {
    const actorFor = (uid: string) => {
      const member = entry.members.find((item) => item.userId === uid || item.id === uid)
      return { id: uid, name: member?.name ?? 'A traveller' }
    }

    for (const member of entry.members) {
      if (member.joinedAt) {
        events.push({
          id: `member-joined-${entry.trip.id}-${member.id}`,
          tripId: entry.trip.id,
          tripName: entry.trip.name,
          actor: { id: member.userId, name: member.name },
          occurredAt: member.joinedAt,
          kind: 'member-joined',
        })
      }
      if (member.leftAt) {
        events.push({
          id: `member-left-${entry.trip.id}-${member.id}`,
          tripId: entry.trip.id,
          tripName: entry.trip.name,
          actor: { id: member.userId, name: member.name },
          occurredAt: member.leftAt,
          kind: 'member-left',
        })
      }
    }

    for (const expense of entry.expenses) {
      if (!expense.createdAt || !expense.createdBy || !Number.isFinite(Date.parse(expense.createdAt))) continue
      events.push({
        id: `expense-${entry.trip.id}-${expense.id}`,
        tripId: entry.trip.id,
        tripName: entry.trip.name,
        actor: actorFor(expense.createdBy),
        occurredAt: expense.createdAt,
        kind: 'expense-added',
        label: expense.title || 'shared',
        amountMinor: expense.amountMinor,
        currency: expense.currency,
      })
    }

    for (const settlement of entry.settlements) {
      if (
        settlement.status !== 'recorded' ||
        !settlement.createdAt ||
        !settlement.createdBy ||
        !Number.isFinite(Date.parse(settlement.createdAt))
      ) continue
      const recipient = entry.members.find((item) => item.id === settlement.toMemberId)
      const toName = recipient?.userId === userUid
        ? userUid
        : recipient?.name ?? 'another traveller'
      events.push({
        id: `settlement-${entry.trip.id}-${settlement.id}`,
        tripId: entry.trip.id,
        tripName: entry.trip.name,
        actor: actorFor(settlement.createdBy),
        occurredAt: settlement.createdAt,
        kind: 'settlement-recorded',
        toName,
        amountMinor: settlement.amountMinor,
        currency: settlement.currency,
      })
    }
  }

  return events
    .filter((event) => Number.isFinite(Date.parse(event.occurredAt)))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 100)
}

/**
 * Orchestrates real-time subscriptions for the authenticated user's dashboard:
 * - Queries owned (`createdBy == uid`) and joined (`memberIds array-contains uid`) trips.
 * - Attaches per-trip subcollection listeners (`members`, `stops`, `expenses`, `settlements`) once per trip ID.
 * - Cleans up listeners when trips are removed, user changes, signs out, or component unmounts.
 */
export function subscribeToLiveDashboard(
  userUid: string,
  onUpdate: (snapshot: LiveDashboardSnapshot) => void,
  source?: LiveDashboardSubscriptionSource,
): Unsubscribe {
  const resolvedSource = source ?? (() => {
    const db = getFirestoreDb()
    return db ? createFirestoreDashboardSource(db) : null
  })()

  if (!resolvedSource) {
    onUpdate({
      loading: false,
      trips: [],
      balances: null,
      ledgerIssues: [],
      activity: [],
      error: 'Your trips are temporarily unavailable right now. Please try again in a moment.',
      balancesError: 'We could not connect to your balances right now.',
    })
    return () => {}
  }

  let disposed = false
  let ownerTrips: RawTripRecord[] = []
  let memberTrips: RawTripRecord[] = []
  let ownerLoaded = false
  let memberLoaded = false
  let hasEmittedInitialReady = false
  let topLevelError: string | null = null

  const tripStates = new Map<string, TripSubState>()

  function cleanupTripEntry(entry: TripSubState) {
    for (const unsub of entry.unsubscribers) {
      try {
        unsub()
      } catch {
        // Ignore cleanup errors on already-closed listeners.
      }
    }
    entry.unsubscribers = []
  }

  function isEntryReady(entry: TripSubState) {
    return (
      (entry.membersLoaded || entry.membersError) &&
      entry.stopsLoaded &&
      (entry.expensesLoaded || entry.expensesError) &&
      (entry.settlementsLoaded || entry.settlementsError)
    )
  }

  function emit() {
    if (disposed) return

    if (topLevelError) {
      onUpdate({
        loading: false,
        trips: [],
        balances: null,
        ledgerIssues: [],
        activity: [],
        error: topLevelError,
        balancesError: topLevelError,
      })
      return
    }

    if (!ownerLoaded || !memberLoaded) {
      onUpdate({
        loading: true,
        trips: [],
        balances: null,
        ledgerIssues: [],
        activity: [],
        error: null,
        balancesError: null,
      })
      return
    }

    const entries = [...tripStates.values()]
    const readyEntries = entries.filter(isEntryReady)

    if (!hasEmittedInitialReady && readyEntries.length !== entries.length) {
      onUpdate({
        loading: true,
        trips: [],
        balances: null,
        ledgerIssues: [],
        activity: [],
        error: null,
        balancesError: null,
      })
      return
    }

    hasEmittedInitialReady = true
    const activeEntries = readyEntries

    const trips = activeEntries.map((entry) =>
      assembleTripSummary(entry.trip, entry.members, entry.stops),
    )

    const hasLedgerFailure = activeEntries.some(
      (entry) => entry.expensesError || entry.settlementsError || entry.membersError,
    )
    if (hasLedgerFailure) {
      onUpdate({
        loading: false,
        trips,
        balances: null,
        ledgerIssues: [],
        activity: [],
        error: null,
        balancesError: 'Some trip expenses or payments could not be loaded just now. Try again in a moment.',
      })
      return
    }

    const ledgers: TripLedgerSnapshot[] = activeEntries.map((entry) => ({
      tripId: entry.trip.id,
      tripName: entry.trip.name,
      currency: entry.trip.baseCurrency,
      members: entry.members,
      expenses: entry.expenses,
      settlements: entry.settlements,
    }))

    const computed = computeDashboardBalancesForUser(ledgers, userUid)

    onUpdate({
      loading: false,
      trips,
      balances: computed.hasUnreconciledCorruption ? null : computed.summaries,
      ledgerIssues: computed.ledgerIssues,
      activity: buildLiveActivityEvents(activeEntries, userUid),
      error: null,
      balancesError: computed.hasUnreconciledCorruption
        ? 'Some trip balances could not be reconciled safely. Open the affected trip to review its ledger.'
        : null,
    })
  }

  function syncTripSubscriptions() {
    if (disposed) return

    const merged = mergeAndDeduplicateTrips(ownerTrips, memberTrips, userUid)
    const nextIds = new Set(merged.map((trip) => trip.id))

    // Tear down listeners for trips the user is no longer part of.
    for (const [tripId, entry] of tripStates.entries()) {
      if (!nextIds.has(tripId)) {
        cleanupTripEntry(entry)
        tripStates.delete(tripId)
      }
    }

    // Update existing entries in place or attach listeners once for newly discovered trips.
    for (const trip of merged) {
      const existing = tripStates.get(trip.id)
      if (existing) {
        existing.trip = trip
        continue
      }

      const entry: TripSubState = {
        trip,
        members: [],
        stops: [],
        expenses: [],
        settlements: [],
        membersLoaded: false,
        stopsLoaded: false,
        expensesLoaded: false,
        settlementsLoaded: false,
        membersError: false,
        expensesError: false,
        settlementsError: false,
        unsubscribers: [],
      }
      tripStates.set(trip.id, entry)

      try {
        const unsubMembers = resolvedSource!.subscribeTripMembers(
          trip.id,
          (members) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            entry.members = members
            entry.membersLoaded = true
            entry.membersError = false
            emit()
          },
          (error) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            console.error(`Could not load members for trip ${trip.id}.`, error)
            entry.membersLoaded = true
            entry.membersError = true
            emit()
          },
        )

        const unsubStops = resolvedSource!.subscribeTripStops(
          trip.id,
          (stops) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            entry.stops = stops
            entry.stopsLoaded = true
            emit()
          },
          (error) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            console.error(`Could not load route stops for trip ${trip.id}.`, error)
            entry.stops = []
            entry.stopsLoaded = true
            emit()
          },
        )

        const unsubExpenses = resolvedSource!.subscribeTripExpenses(
          trip.id,
          (expenses) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            entry.expenses = expenses
            entry.expensesLoaded = true
            entry.expensesError = false
            emit()
          },
          (error) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            console.error(`Could not load expenses for trip ${trip.id}.`, error)
            entry.expensesLoaded = true
            entry.expensesError = true
            emit()
          },
        )

        const unsubSettlements = resolvedSource!.subscribeTripSettlements(
          trip.id,
          (settlements) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            entry.settlements = settlements
            entry.settlementsLoaded = true
            entry.settlementsError = false
            emit()
          },
          (error) => {
            if (disposed || tripStates.get(trip.id) !== entry) return
            console.error(`Could not load settlements for trip ${trip.id}.`, error)
            entry.settlementsLoaded = true
            entry.settlementsError = true
            emit()
          },
        )

        entry.unsubscribers = [unsubMembers, unsubStops, unsubExpenses, unsubSettlements]
      } catch (error) {
        console.error(`Could not subscribe to trip ${trip.id} subcollections.`, error)
        entry.membersLoaded = true
        entry.stopsLoaded = true
        entry.expensesLoaded = true
        entry.settlementsLoaded = true
        entry.expensesError = true
      }
    }

    emit()
  }

  emit()

  let unsubOwner: Unsubscribe = () => {}
  let unsubMember: Unsubscribe = () => {}

  try {
    unsubOwner = resolvedSource.subscribeOwnerTrips(
      userUid,
      (trips) => {
        if (disposed) return
        ownerTrips = trips
        ownerLoaded = true
        topLevelError = null
        syncTripSubscriptions()
      },
      (error) => {
        if (disposed) return
        console.error('Could not load owner-created trips for dashboard.', error)
        topLevelError = 'We could not load your trips right now. Check your connection and try again.'
        emit()
      },
    )

    unsubMember = resolvedSource.subscribeMemberTrips(
      userUid,
      (trips) => {
        if (disposed) return
        memberTrips = trips
        memberLoaded = true
        topLevelError = null
        syncTripSubscriptions()
      },
      (error) => {
        if (disposed) return
        console.error('Could not load joined trips for dashboard.', error)
        topLevelError = 'We could not load your trips right now. Check your connection and try again.'
        emit()
      },
    )
  } catch (error) {
    console.error('Could not start live dashboard subscriptions.', error)
    topLevelError = 'We could not load your trips right now. Please try again shortly.'
    emit()
  }

  return () => {
    disposed = true
    try {
      unsubOwner()
    } catch {
      // Ignore unsubscribe failures on cleanup.
    }
    try {
      unsubMember()
    } catch {
      // Ignore unsubscribe failures on cleanup.
    }
    for (const entry of tripStates.values()) {
      cleanupTripEntry(entry)
    }
    tripStates.clear()
  }
}

export { computeTripBalances }
