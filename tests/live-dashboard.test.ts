import { describe, expect, it, vi } from 'vitest'

import { buildLiveShellView } from '@/lib/data/dashboard-repository'
import {
  DEFAULT_TRIP_COVER_SRC,
  assembleTripSummary,
  computeDashboardBalancesForUser,
  isValidCoverSrc,
  mapFirestoreMemberDoc,
  mapFirestoreStopDoc,
  mapFirestoreTripDoc,
  mergeAndDeduplicateTrips,
  resolveTripCover,
  resolveTripRoute,
  resolveUserMemberId,
  subscribeToLiveDashboard,
  type LiveDashboardSnapshot,
  type LiveDashboardSubscriptionSource,
  type RawTripMember,
  type RawTripRecord,
  type RawTripStop,
} from '@/lib/data/live-dashboard-repository'
import {
  selectHomeJourneys,
  toTripCardView,
  tripPhase,
} from '@/lib/dashboard/trips'
import { resolveFirstName } from '@/lib/dashboard/use-live-dashboard'
import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'
import { makeExpense, makeSettlement } from './fixtures/ledger-fixtures'

const TODAY = '2026-12-08'
const USER_UID = 'uid-shreya'
const OTHER_UID = 'uid-aman'
const FRIEND_UID = 'uid-riya'
const FORMER_UID = 'uid-kabir'

function rawTrip(overrides: Partial<RawTripRecord> = {}): RawTripRecord {
  return {
    id: 'trip-1',
    name: 'Coorg Coffee Trail',
    origin: 'Bengaluru',
    destination: 'Coorg',
    startDate: '2026-12-05',
    endDate: '2026-12-10',
    baseCurrency: 'INR',
    status: 'active',
    itineraryStatus: 'confirmed',
    route: ['Bengaluru', 'Mysuru', 'Coorg'],
    cover: { src: DEFAULT_TRIP_COVER_SRC, alt: 'Coorg travel cover' },
    memberCount: 3,
    memberIds: [USER_UID, OTHER_UID, FRIEND_UID],
    createdBy: USER_UID,
    ...overrides,
  }
}

function rawMember(overrides: Partial<RawTripMember> = {}): RawTripMember {
  return {
    id: USER_UID,
    userId: USER_UID,
    name: 'Shreya Kumari',
    role: 'admin',
    status: 'joined',
    joinedAt: '2026-12-01T08:00:00.000Z',
    joinedOn: '2026-12-01',
    ...overrides,
  }
}

interface FakeRealtimeDriver {
  source: LiveDashboardSubscriptionSource
  counts: {
    ownerSubscribed: number
    memberSubscribed: number
    ownerUnsubscribed: number
    memberUnsubscribed: number
    subcollectionSubscribed: Map<string, number>
    subcollectionUnsubscribed: Map<string, number>
  }
  emitOwner: (uid: string, trips: RawTripRecord[]) => void
  emitMember: (uid: string, trips: RawTripRecord[]) => void
  failOwner: (uid: string, error: Error) => void
  failMember: (uid: string, error: Error) => void
  emitMembers: (tripId: string, members: RawTripMember[]) => void
  emitStops: (tripId: string, stops: RawTripStop[]) => void
  emitExpenses: (tripId: string, expenses: TripExpense[]) => void
  emitSettlements: (tripId: string, settlements: TripSettlement[]) => void
  failExpenses: (tripId: string, error: Error) => void
  failSettlements: (tripId: string, error: Error) => void
}

function createFakeRealtimeDriver(): FakeRealtimeDriver {
  const ownerListeners = new Map<string, { onNext: (trips: RawTripRecord[]) => void; onError: (error: Error) => void }>()
  const memberListeners = new Map<string, { onNext: (trips: RawTripRecord[]) => void; onError: (error: Error) => void }>()
  const tripMembersListeners = new Map<string, { onNext: (m: RawTripMember[]) => void; onError: (e: Error) => void }>()
  const tripStopsListeners = new Map<string, { onNext: (s: RawTripStop[]) => void; onError: (e: Error) => void }>()
  const tripExpensesListeners = new Map<string, { onNext: (ex: TripExpense[]) => void; onError: (e: Error) => void }>()
  const tripSettlementsListeners = new Map<string, { onNext: (st: TripSettlement[]) => void; onError: (e: Error) => void }>()

  const counts = {
    ownerSubscribed: 0,
    memberSubscribed: 0,
    ownerUnsubscribed: 0,
    memberUnsubscribed: 0,
    subcollectionSubscribed: new Map<string, number>(),
    subcollectionUnsubscribed: new Map<string, number>(),
  }

  function inc(map: Map<string, number>, key: string) {
    map.set(key, (map.get(key) ?? 0) + 1)
  }

  const source: LiveDashboardSubscriptionSource = {
    subscribeOwnerTrips(uid, onNext, onError) {
      counts.ownerSubscribed += 1
      ownerListeners.set(uid, { onNext, onError })
      return () => {
        counts.ownerUnsubscribed += 1
        ownerListeners.delete(uid)
      }
    },
    subscribeMemberTrips(uid, onNext, onError) {
      counts.memberSubscribed += 1
      memberListeners.set(uid, { onNext, onError })
      return () => {
        counts.memberUnsubscribed += 1
        memberListeners.delete(uid)
      }
    },
    subscribeTripMembers(tripId, onNext, onError) {
      inc(counts.subcollectionSubscribed, `${tripId}:members`)
      tripMembersListeners.set(tripId, { onNext, onError })
      return () => {
        inc(counts.subcollectionUnsubscribed, `${tripId}:members`)
        tripMembersListeners.delete(tripId)
      }
    },
    subscribeTripStops(tripId, onNext, onError) {
      inc(counts.subcollectionSubscribed, `${tripId}:stops`)
      tripStopsListeners.set(tripId, { onNext, onError })
      return () => {
        inc(counts.subcollectionUnsubscribed, `${tripId}:stops`)
        tripStopsListeners.delete(tripId)
      }
    },
    subscribeTripExpenses(tripId, onNext, onError) {
      inc(counts.subcollectionSubscribed, `${tripId}:expenses`)
      tripExpensesListeners.set(tripId, { onNext, onError })
      return () => {
        inc(counts.subcollectionUnsubscribed, `${tripId}:expenses`)
        tripExpensesListeners.delete(tripId)
      }
    },
    subscribeTripSettlements(tripId, onNext, onError) {
      inc(counts.subcollectionSubscribed, `${tripId}:settlements`)
      tripSettlementsListeners.set(tripId, { onNext, onError })
      return () => {
        inc(counts.subcollectionUnsubscribed, `${tripId}:settlements`)
        tripSettlementsListeners.delete(tripId)
      }
    },
  }

  return {
    source,
    counts,
    emitOwner: (uid, trips) => ownerListeners.get(uid)?.onNext(trips),
    emitMember: (uid, trips) => memberListeners.get(uid)?.onNext(trips),
    failOwner: (uid, error) => ownerListeners.get(uid)?.onError(error),
    failMember: (uid, error) => memberListeners.get(uid)?.onError(error),
    emitMembers: (tripId, members) => tripMembersListeners.get(tripId)?.onNext(members),
    emitStops: (tripId, stops) => tripStopsListeners.get(tripId)?.onNext(stops),
    emitExpenses: (tripId, expenses) => tripExpensesListeners.get(tripId)?.onNext(expenses),
    emitSettlements: (tripId, settlements) => tripSettlementsListeners.get(tripId)?.onNext(settlements),
    failExpenses: (tripId, error) => tripExpensesListeners.get(tripId)?.onError(error),
    failSettlements: (tripId, error) => tripSettlementsListeners.get(tripId)?.onError(error),
  }
}

describe('Live dashboard — Trip retrieval & mapping', () => {
  it('merges created and joined trips, deduplicates by ID, and excludes unrelated trips', () => {
    const ownedTrip = rawTrip({ id: 'trip-owned', createdBy: USER_UID, memberIds: [USER_UID] })
    const sharedTrip = rawTrip({ id: 'trip-shared', createdBy: USER_UID, memberIds: [USER_UID, OTHER_UID] })
    const joinedTrip = rawTrip({ id: 'trip-joined', createdBy: OTHER_UID, memberIds: [OTHER_UID, USER_UID] })
    const unrelatedTrip = rawTrip({ id: 'trip-unrelated', createdBy: OTHER_UID, memberIds: [OTHER_UID, FRIEND_UID] })

    const merged = mergeAndDeduplicateTrips(
      [ownedTrip, sharedTrip],
      [sharedTrip, joinedTrip, unrelatedTrip],
      USER_UID,
    )

    expect(merged.map((t) => t.id)).toEqual(['trip-owned', 'trip-shared', 'trip-joined'])
  })


  it('keeps one listener set when owner and member queries overlap for the same trip', () => {
    const driver = createFakeRealtimeDriver()
    const snapshots: LiveDashboardSnapshot[] = []
    const unsubscribe = subscribeToLiveDashboard(USER_UID, (snapshot) => snapshots.push(snapshot), driver.source)
    const owned = rawTrip({ id: 'overlap-trip', createdBy: USER_UID, memberIds: [USER_UID, OTHER_UID] })

    driver.emitOwner(USER_UID, [owned])
    driver.emitMember(USER_UID, [owned])

    expect(driver.counts.subcollectionSubscribed.get('overlap-trip:members')).toBe(1)
    expect(driver.counts.subcollectionSubscribed.get('overlap-trip:stops')).toBe(1)
    expect(driver.counts.subcollectionSubscribed.get('overlap-trip:expenses')).toBe(1)
    expect(driver.counts.subcollectionSubscribed.get('overlap-trip:settlements')).toBe(1)

    unsubscribe()
    expect(driver.counts.subcollectionUnsubscribed.get('overlap-trip:members')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('overlap-trip:stops')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('overlap-trip:expenses')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('overlap-trip:settlements')).toBe(1)
  })

  it('displays real member names and active traveller count while excluding former and pending members', () => {
    const trip = rawTrip({ id: 'trip-coorg', memberCount: 99 })
    const members: RawTripMember[] = [
      rawMember({ id: USER_UID, userId: USER_UID, name: 'Ananya Rao', role: 'admin', status: 'joined' }),
      rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Vikram Nair', role: 'member', status: 'joined' }),
      rawMember({ id: FORMER_UID, userId: FORMER_UID, name: 'Kabir Shah', role: 'member', status: 'left', leftOn: '2026-12-06' }),
      rawMember({ id: 'uid-pending', userId: 'uid-pending', name: 'Invited Guest', role: 'member', status: 'pending-invite' }),
    ]

    const summary = assembleTripSummary(trip, members, [])
    const card = toTripCardView(summary, TODAY)

    expect(card.memberNames).toEqual(['Ananya Rao', 'Vikram Nair'])
    expect(card.travellerCount).toBe(2)
    // Historical member remains preserved on TripSummary.members for ledger/audit needs
    expect(summary.members.some((m) => m.userId === FORMER_UID && m.status === 'left')).toBe(true)
  })

  it('orders route stops by numeric order, falls back to trip.route, and anchors origin and destination', () => {
    const orderedStops: RawTripStop[] = [
      { id: 's3', name: 'Madikeri', order: 200 },
      { id: 's1', name: 'Bengaluru', order: 0 },
      { id: 's2', name: 'Mysuru', order: 100 },
    ]
    expect(resolveTripRoute(orderedStops, ['Legacy'], 'Bengaluru', 'Madikeri')).toEqual([
      'Bengaluru',
      'Mysuru',
      'Madikeri',
    ])

    // When stops are empty, falls back to legacy trip.route and anchors endpoints
    expect(resolveTripRoute([], ['Jaipur', 'Pushkar'], 'Delhi', 'Udaipur')).toEqual([
      'Delhi',
      'Jaipur',
      'Pushkar',
      'Udaipur',
    ])

    // Maps valid stop docs and ignores malformed ones
    expect(mapFirestoreStopDoc('s1', { name: '  Leh  ', order: 1 })).toEqual({ id: 's1', name: 'Leh', order: 1 })
    expect(mapFirestoreStopDoc('s2', { name: '   ', order: 2 })).toBeNull()
  })

  it('validates cover images and never falls back to the Rajasthan demo image for unrelated trips', () => {
    expect(isValidCoverSrc('/images/trips/goa-palolem.png')).toBe(true)
    expect(isValidCoverSrc('https://cdn.example.com/photo.jpg')).toBe(true)
    expect(isValidCoverSrc('javascript:alert(1)')).toBe(false)
    expect(isValidCoverSrc('//evil.example.com/a.png')).toBe(false)
    expect(isValidCoverSrc('/images/../secret.png')).toBe(false)

    const fallback = resolveTripCover(null, 'Hampi', 'Hampi Ruins')
    expect(fallback.src).toBe(DEFAULT_TRIP_COVER_SRC)
    expect(fallback.src).not.toContain('udaipur-lake')
    expect(fallback.src).not.toContain('rajasthan')

    const validStored = resolveTripCover(
      { src: '/images/trips/kerala-backwaters.png', alt: 'Kerala canals' },
      'Kerala',
      'Kerala Trip',
    )
    expect(validStored).toEqual({ src: '/images/trips/kerala-backwaters.png', alt: 'Kerala canals' })

    const parsedDoc = mapFirestoreTripDoc('trip-hampi', {
      name: 'Hampi Ruins',
      origin: 'Bengaluru',
      destination: 'Hampi',
      startDate: '2026-12-20',
      endDate: '2026-12-23',
      baseCurrency: 'INR',
      status: 'active',
      createdBy: USER_UID,
      memberIds: [USER_UID],
    })
    expect(parsedDoc?.cover.src).toBe(DEFAULT_TRIP_COVER_SRC)
  })

  it('maps member documents with explicit userId distinct from document ID', () => {
    const mapped = mapFirestoreMemberDoc('member-doc-42', {
      userId: USER_UID,
      name: 'Meera Iyer',
      role: 'member',
      status: 'joined',
      joinedAt: '2026-12-01T10:00:00.000Z',
    })
    expect(mapped.id).toBe('member-doc-42')
    expect(mapped.userId).toBe(USER_UID)
    expect(resolveUserMemberId([mapped], USER_UID)).toBe('member-doc-42')
  })
})

describe('Live dashboard — Trip classification, progress & Home selection', () => {
  it('classifies in-progress, upcoming, planning, closed, and past trips accurately', () => {
    const activeMembers = [rawMember()]
    const inProgress = assembleTripSummary(
      rawTrip({ id: 't-inprog', startDate: '2026-12-05', endDate: '2026-12-10', status: 'active', itineraryStatus: 'confirmed' }),
      activeMembers,
      [],
    )
    const upcomingConfirmed = assembleTripSummary(
      rawTrip({ id: 't-up', startDate: '2026-12-15', endDate: '2026-12-18', status: 'active', itineraryStatus: 'confirmed' }),
      activeMembers,
      [],
    )
    const planningDraft = assembleTripSummary(
      rawTrip({ id: 't-plan', startDate: '2026-12-25', endDate: '2026-12-30', status: 'active', itineraryStatus: 'draft' }),
      activeMembers,
      [],
    )
    const closedDespiteDates = assembleTripSummary(
      rawTrip({ id: 't-closed', startDate: '2026-12-05', endDate: '2026-12-10', status: 'closed', itineraryStatus: 'confirmed' }),
      activeMembers,
      [],
    )
    const pastEnded = assembleTripSummary(
      rawTrip({ id: 't-past', startDate: '2026-11-01', endDate: '2026-11-05', status: 'active', itineraryStatus: 'confirmed' }),
      activeMembers,
      [],
    )

    expect(tripPhase(inProgress, TODAY)).toBe('in-progress')
    expect(tripPhase(upcomingConfirmed, TODAY)).toBe('upcoming')
    expect(tripPhase(planningDraft, TODAY)).toBe('planning')
    expect(tripPhase(closedDespiteDates, TODAY)).toBe('completed')
    expect(tripPhase(pastEnded, TODAY)).toBe('completed')
  })

  it('calculates inclusive day progress correctly (5 Dec – 10 Dec on 8 Dec = Day 4 of 6)', () => {
    const trip = assembleTripSummary(
      rawTrip({ startDate: '2026-12-05', endDate: '2026-12-10', status: 'active' }),
      [rawMember()],
      [],
    )
    const card = toTripCardView(trip, '2026-12-08')
    expect(card.phase).toBe('in-progress')
    expect(card.progress).toEqual({ day: 4, totalDays: 6 })
  })

  it('renders ALL multiple in-progress trips sorted by nearest end date and places upcoming trips below without duplication', () => {
    const members = [rawMember()]
    const tripLonger = assembleTripSummary(
      rawTrip({ id: 'ip-long', name: 'Ladakh Drive', startDate: '2026-12-06', endDate: '2026-12-14' }),
      members,
      [],
    )
    const tripShorter = assembleTripSummary(
      rawTrip({ id: 'ip-short', name: 'Coorg Retreat', startDate: '2026-12-07', endDate: '2026-12-09' }),
      members,
      [],
    )
    const tripUpcoming = assembleTripSummary(
      rawTrip({ id: 'up-1', name: 'Goa New Year', startDate: '2026-12-29', endDate: '2027-01-02', itineraryStatus: 'confirmed' }),
      members,
      [],
    )
    const tripPlanning = assembleTripSummary(
      rawTrip({ id: 'up-2', name: 'Spiti Summer', startDate: '2027-05-01', endDate: '2027-05-09', itineraryStatus: 'draft' }),
      members,
      [],
    )
    const tripPast = assembleTripSummary(
      rawTrip({ id: 'past-1', name: 'Old Pondicherry', startDate: '2026-10-01', endDate: '2026-10-03' }),
      members,
      [],
    )
    const tripLeft = assembleTripSummary(
      rawTrip({ id: 'left-1', name: 'Left Active Trip', startDate: '2026-12-06', endDate: '2026-12-10' }),
      [rawMember({ status: 'left', leftOn: '2026-12-07' })],
      [],
    )

    const selection = selectHomeJourneys(
      [tripLonger, tripShorter, tripUpcoming, tripPlanning, tripPast, tripLeft],
      TODAY,
      USER_UID,
    )

    expect(selection.hasInProgress).toBe(true)
    expect(selection.featured.map((t) => t.id)).toEqual(['ip-short', 'ip-long'])
    expect(selection.upcoming.map((t) => t.id)).toEqual(['up-1', 'up-2'])
    // Completed and left trips do not appear in featured or upcoming
    const featuredAndUpcomingIds = [...selection.featured, ...selection.upcoming].map((t) => t.id)
    expect(featuredAndUpcomingIds).not.toContain('past-1')
    expect(featuredAndUpcomingIds).not.toContain('left-1')
    // Zero duplicates
    expect(new Set(featuredAndUpcomingIds).size).toBe(featuredAndUpcomingIds.length)
  })

  it('features the nearest upcoming/planned trip when none are in progress and puts remaining upcoming trips below without duplication', () => {
    const members = [rawMember()]
    const nearPlanning = assembleTripSummary(
      rawTrip({ id: 'plan-near', startDate: '2026-12-12', endDate: '2026-12-15', itineraryStatus: 'draft' }),
      members,
      [],
    )
    const laterConfirmed = assembleTripSummary(
      rawTrip({ id: 'up-later', startDate: '2026-12-22', endDate: '2026-12-26', itineraryStatus: 'confirmed' }),
      members,
      [],
    )
    const pastTrip = assembleTripSummary(
      rawTrip({ id: 'past-only', startDate: '2026-10-01', endDate: '2026-10-04' }),
      members,
      [],
    )

    const selection = selectHomeJourneys([laterConfirmed, nearPlanning, pastTrip], TODAY, USER_UID)
    expect(selection.hasInProgress).toBe(false)
    expect(selection.featured.map((t) => t.id)).toEqual(['plan-near'])
    expect(selection.featured[0]?.phase).toBe('planning')
    expect(selection.upcoming.map((t) => t.id)).toEqual(['up-later'])
    expect(selection.upcoming.map((t) => t.id)).not.toContain('plan-near')
    expect(selection.upcoming.map((t) => t.id)).not.toContain('past-only')
  })
})

describe('Live dashboard — Financial balances across all trips', () => {
  it('keeps separate trips un-netted (Owed to you vs You owe) and never nets across trips', () => {
    // Rajasthan: user paid ₹5,000 split equally with Aman -> user net = +₹2,500 (250_000 paise)
    // Goa: Aman paid ₹2,400 split equally with user -> user net = -₹1,200 (-120_000 paise)
    // Kerala: user paid ₹1,600 split equally with Riya -> user net = +₹800 (80_000 paise)
    const membersA = [rawMember({ id: USER_UID, userId: USER_UID }), rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Aman' })]
    const membersK = [rawMember({ id: USER_UID, userId: USER_UID }), rawMember({ id: FRIEND_UID, userId: FRIEND_UID, name: 'Riya' })]

    const result = computeDashboardBalancesForUser(
      [
        {
          tripId: 't-raj',
          tripName: 'Rajasthan Escape',
          currency: 'INR',
          members: membersA,
          expenses: [
            makeExpense({
              id: 'e1',
              amountMinor: 500_000,
              currency: 'INR',
              paidByMemberId: USER_UID,
              participantIds: [USER_UID, OTHER_UID],
            }),
          ],
          settlements: [],
        },
        {
          tripId: 't-goa',
          tripName: 'Goa Trip',
          currency: 'INR',
          members: membersA,
          expenses: [
            makeExpense({
              id: 'e2',
              amountMinor: 240_000,
              currency: 'INR',
              paidByMemberId: OTHER_UID,
              participantIds: [USER_UID, OTHER_UID],
            }),
          ],
          settlements: [],
        },
        {
          tripId: 't-ker',
          tripName: 'Kerala Trip',
          currency: 'INR',
          members: membersK,
          expenses: [
            makeExpense({
              id: 'e3',
              amountMinor: 160_000,
              currency: 'INR',
              paidByMemberId: USER_UID,
              participantIds: [USER_UID, FRIEND_UID],
            }),
          ],
          settlements: [],
        },
      ],
      USER_UID,
    )

    expect(result.ledgerIssues).toEqual([])
    expect(result.summaries).toHaveLength(1)
    const inr = result.summaries[0]!
    expect(inr.currency).toBe('INR')
    expect(inr.owedToYou.totalMinor).toBe(330_000) // ₹3,300 (NOT netted to ₹2,100)
    expect(inr.owedToYou.trips).toEqual([
      { tripId: 't-raj', tripName: 'Rajasthan Escape', amountMinor: 250_000 },
      { tripId: 't-ker', tripName: 'Kerala Trip', amountMinor: 80_000 },
    ])
    expect(inr.youOwe.totalMinor).toBe(120_000) // ₹1,200
    expect(inr.youOwe.trips).toEqual([{ tripId: 't-goa', tripName: 'Goa Trip', amountMinor: 120_000 }])
  })

  it('reduces balances on recorded settlements, ignores voided settlements, and reaches all-settled when square', () => {
    const members = [
      rawMember({ id: USER_UID, userId: USER_UID }),
      rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Aman' }),
    ]
    const expense = makeExpense({
      id: 'e1',
      amountMinor: 200_000,
      currency: 'INR',
      paidByMemberId: USER_UID,
      participantIds: [USER_UID, OTHER_UID],
    })

    // Partial recorded settlement + voided settlement
    const partial = computeDashboardBalancesForUser(
      [
        {
          tripId: 't1',
          tripName: 'Pondicherry',
          currency: 'INR',
          members,
          expenses: [expense],
          settlements: [
            makeSettlement({
              id: 's1',
              fromMemberId: OTHER_UID,
              toMemberId: USER_UID,
              amountMinor: 40_000,
              currency: 'INR',
              status: 'recorded',
            }),
            makeSettlement({
              id: 's2',
              fromMemberId: OTHER_UID,
              toMemberId: USER_UID,
              amountMinor: 60_000,
              currency: 'INR',
              status: 'voided',
            }),
          ],
        },
      ],
      USER_UID,
    )
    expect(partial.summaries[0]?.owedToYou.totalMinor).toBe(60_000)

    // Full recorded settlement -> all-settled empty summaries
    const settled = computeDashboardBalancesForUser(
      [
        {
          tripId: 't1',
          tripName: 'Pondicherry',
          currency: 'INR',
          members,
          expenses: [expense],
          settlements: [
            makeSettlement({
              id: 's-full',
              fromMemberId: OTHER_UID,
              toMemberId: USER_UID,
              amountMinor: 100_000,
              currency: 'INR',
              status: 'recorded',
            }),
          ],
        },
      ],
      USER_UID,
    )
    expect(settled.summaries).toEqual([])
  })

  it('never combines different currencies (INR, USD, EUR stay separate)', () => {
    const members = [
      rawMember({ id: USER_UID, userId: USER_UID }),
      rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Aman' }),
    ]

    const result = computeDashboardBalancesForUser(
      [
        {
          tripId: 't-inr',
          tripName: 'Goa',
          currency: 'INR',
          members,
          expenses: [makeExpense({ id: 'e-inr', amountMinor: 200_000, currency: 'INR', paidByMemberId: USER_UID, participantIds: [USER_UID, OTHER_UID] })],
          settlements: [],
        },
        {
          tripId: 't-usd',
          tripName: 'Utah Roadtrip',
          currency: 'USD',
          members,
          expenses: [makeExpense({ id: 'e-usd', amountMinor: 40_000, currency: 'USD', paidByMemberId: OTHER_UID, participantIds: [USER_UID, OTHER_UID] })],
          settlements: [],
        },
        {
          tripId: 't-eur',
          tripName: 'Lisbon',
          currency: 'EUR',
          members,
          expenses: [makeExpense({ id: 'e-eur', amountMinor: 30_000, currency: 'EUR', paidByMemberId: USER_UID, participantIds: [USER_UID, OTHER_UID] })],
          settlements: [],
        },
      ],
      USER_UID,
    )

    expect(result.summaries.map((s) => s.currency)).toEqual(['INR', 'USD', 'EUR'])
    expect(result.summaries[0]?.owedToYou.totalMinor).toBe(100_000)
    expect(result.summaries[1]?.youOwe.totalMinor).toBe(20_000)
    expect(result.summaries[2]?.owedToYou.totalMinor).toBe(15_000)
  })

  it('includes closed trips and former members with historical obligations, and resolves custom member document IDs', () => {
    const members: RawTripMember[] = [
      // Distinct member doc ID mapped via userId
      rawMember({ id: 'member-shreya-doc', userId: USER_UID, name: 'Shreya', status: 'left', leftOn: '2026-10-02' }),
      rawMember({ id: 'member-kabir-doc', userId: FORMER_UID, name: 'Kabir', status: 'left', leftOn: '2026-10-03' }),
    ]

    const result = computeDashboardBalancesForUser(
      [
        {
          tripId: 'trip-closed-1',
          tripName: 'Closed Sikkim Trip',
          currency: 'INR',
          members,
          expenses: [
            makeExpense({
              id: 'e-hist',
              amountMinor: 300_000,
              currency: 'INR',
              paidByMemberId: 'member-shreya-doc',
              participantIds: ['member-shreya-doc', 'member-kabir-doc'],
            }),
          ],
          settlements: [],
        },
      ],
      USER_UID,
    )

    expect(result.summaries).toHaveLength(1)
    expect(result.summaries[0]?.owedToYou.totalMinor).toBe(150_000)
    expect(result.summaries[0]?.owedToYou.trips[0]?.tripId).toBe('trip-closed-1')
  })

  it('excludes invalid ledger entries and surfaces ledgerIssues instead of silently misleading', () => {
    const members = [
      rawMember({ id: USER_UID, userId: USER_UID }),
      rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Aman' }),
    ]
    const corruptedExpense = makeExpense({
      id: 'e-bad',
      amountMinor: 500_000,
      currency: 'INR',
      paidByMemberId: USER_UID,
      splits: [
        { memberId: USER_UID, amountMinor: 100_000 },
        { memberId: OTHER_UID, amountMinor: 100_000 }, // does not sum to 500_000!
      ],
    })
    const validExpense = makeExpense({
      id: 'e-ok',
      amountMinor: 100_000,
      currency: 'INR',
      paidByMemberId: USER_UID,
      participantIds: [USER_UID, OTHER_UID],
    })

    const result = computeDashboardBalancesForUser(
      [
        {
          tripId: 'trip-issue',
          tripName: 'Messy Ledger Trip',
          currency: 'INR',
          members,
          expenses: [validExpense, corruptedExpense],
          settlements: [],
        },
      ],
      USER_UID,
    )

    // Only validExpense contributes (₹500), corruptedExpense is excluded AND flagged
    expect(result.summaries[0]?.owedToYou.totalMinor).toBe(50_000)
    expect(result.ledgerIssues).toEqual([{ tripId: 'trip-issue', tripName: 'Messy Ledger Trip', issueCount: 1 }])
  })
})

describe('Live dashboard — Real-time subscriptions, reliability & cleanup', () => {
  it('stays loading until queries and subcollections resolve, never emits demo data, and shows empty state for new users', () => {
    const shell = buildLiveShellView(new Date('2026-12-08T10:00:00.000Z'))
    expect(shell.source).toBe('live')
    expect(shell.hasTrips).toBe(false)
    expect(shell.featured).toBeUndefined()
    expect(shell.allJourneys).toEqual([])
    expect(shell.notifications).toEqual([])
    expect(shell.user.displayName).not.toBe('Shreya Kumari')

    const driver = createFakeRealtimeDriver()
    const snapshots: LiveDashboardSnapshot[] = []
    const unsub = subscribeToLiveDashboard(USER_UID, (snap) => snapshots.push(snap), driver.source)

    // Initially loading, no demo trips
    expect(snapshots[snapshots.length - 1]?.loading).toBe(true)
    expect(snapshots[snapshots.length - 1]?.trips).toEqual([])

    // Only owner query arrived -> still loading until member query arrives
    driver.emitOwner(USER_UID, [])
    expect(snapshots[snapshots.length - 1]?.loading).toBe(true)

    // Member query arrives empty -> first-time empty state
    driver.emitMember(USER_UID, [])
    const ready = snapshots[snapshots.length - 1]!
    expect(ready.loading).toBe(false)
    expect(ready.trips).toEqual([])
    expect(ready.balances).toEqual([])
    expect(ready.error).toBeNull()

    unsub()
  })

  it('surfaces Firestore errors honestly without falling back to demo data', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const driver = createFakeRealtimeDriver()
    const snapshots: LiveDashboardSnapshot[] = []
    const unsub = subscribeToLiveDashboard(USER_UID, (snap) => snapshots.push(snap), driver.source)

    driver.failOwner(USER_UID, new Error('Firestore permission-denied'))
    const latest = snapshots[snapshots.length - 1]!
    expect(latest.loading).toBe(false)
    expect(latest.error).toBeTruthy()
    expect(latest.trips).toEqual([])
    expect(latest.balances).toBeNull()

    unsub()
    errorSpy.mockRestore()
  })

  it('refreshes balances in real time on expense add, settlement record, settlement void, and trip join without duplicating listeners', () => {
    const driver = createFakeRealtimeDriver()
    const snapshots: LiveDashboardSnapshot[] = []
    const unsub = subscribeToLiveDashboard(USER_UID, (snap) => snapshots.push(snap), driver.source)

    const trip1 = rawTrip({ id: 'trip-live-1', name: 'Coorg Trail', status: 'active' })
    const trip1Members = [
      rawMember({ id: USER_UID, userId: USER_UID, name: 'Shreya' }),
      rawMember({ id: OTHER_UID, userId: OTHER_UID, name: 'Aman' }),
    ]

    driver.emitOwner(USER_UID, [trip1])
    driver.emitMember(USER_UID, [trip1])
    driver.emitMembers('trip-live-1', trip1Members)
    driver.emitStops('trip-live-1', [
      { id: 'st1', name: 'Bengaluru', order: 0 },
      { id: 'st2', name: 'Coorg', order: 1 },
    ])
    driver.emitExpenses('trip-live-1', [])
    driver.emitSettlements('trip-live-1', [])

    // Initial ready: 1 trip, all settled
    expect(snapshots[snapshots.length - 1]?.loading).toBe(false)
    expect(snapshots[snapshots.length - 1]?.trips).toHaveLength(1)
    expect(snapshots[snapshots.length - 1]?.balances).toEqual([])
    expect(driver.counts.subcollectionSubscribed.get('trip-live-1:expenses')).toBe(1)

    // 38. Adding an expense refreshes balances live
    const expense = makeExpense({
      id: 'exp-1',
      amountMinor: 400_000,
      currency: 'INR',
      paidByMemberId: USER_UID,
      participantIds: [USER_UID, OTHER_UID],
    })
    driver.emitExpenses('trip-live-1', [expense])
    expect(snapshots[snapshots.length - 1]?.balances?.[0]?.owedToYou.totalMinor).toBe(200_000)

    // 39. Recording a settlement reduces balance live
    const settlement = makeSettlement({
      id: 'set-1',
      fromMemberId: OTHER_UID,
      toMemberId: USER_UID,
      amountMinor: 200_000,
      currency: 'INR',
      status: 'recorded',
    })
    driver.emitSettlements('trip-live-1', [settlement])
    expect(snapshots[snapshots.length - 1]?.balances).toEqual([])

    // Voiding the settlement restores balance live
    driver.emitSettlements('trip-live-1', [{ ...settlement, status: 'voided' }])
    expect(snapshots[snapshots.length - 1]?.balances?.[0]?.owedToYou.totalMinor).toBe(200_000)

    // 40. Joining a second trip refreshes trips & members without duplicating trip-live-1 listeners
    const trip2 = rawTrip({
      id: 'trip-live-2',
      name: 'Gokarna Surf',
      origin: 'Bengaluru',
      destination: 'Gokarna',
      startDate: '2026-12-20',
      endDate: '2026-12-23',
      createdBy: FRIEND_UID,
      memberIds: [FRIEND_UID, USER_UID],
    })
    driver.emitMember(USER_UID, [trip1, trip2])
    expect(driver.counts.subcollectionSubscribed.get('trip-live-1:expenses')).toBe(1)
    expect(driver.counts.subcollectionSubscribed.get('trip-live-2:members')).toBe(1)

    driver.emitMembers('trip-live-2', [
      rawMember({ id: FRIEND_UID, userId: FRIEND_UID, name: 'Riya' }),
      rawMember({ id: USER_UID, userId: USER_UID, name: 'Shreya', role: 'member' }),
    ])
    driver.emitStops('trip-live-2', [
      { id: 'g1', name: 'Bengaluru', order: 0 },
      { id: 'g2', name: 'Gokarna', order: 1 },
    ])
    driver.emitExpenses('trip-live-2', [])
    driver.emitSettlements('trip-live-2', [])

    const latest = snapshots[snapshots.length - 1]!
    expect(latest.trips.map((t) => t.id).sort()).toEqual(['trip-live-1', 'trip-live-2'])
    expect(latest.trips.find((t) => t.id === 'trip-live-2')?.members.map((m) => m.name)).toEqual(['Riya', 'Shreya'])

    // 36. Sign-out / cleanup unsubscribes every listener cleanly
    unsub()
    expect(driver.counts.ownerUnsubscribed).toBe(1)
    expect(driver.counts.memberUnsubscribed).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-1:members')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-1:stops')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-1:expenses')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-1:settlements')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-2:members')).toBe(1)
    expect(driver.counts.subcollectionUnsubscribed.get('trip-live-2:settlements')).toBe(1)
  })

  it('prevents data leakage when switching accounts and ignores late callbacks from disposed subscriptions', () => {
    const driver = createFakeRealtimeDriver()
    const userASnapshots: LiveDashboardSnapshot[] = []
    const userBSnapshots: LiveDashboardSnapshot[] = []

    const unsubA = subscribeToLiveDashboard('uid-user-a', (snap) => userASnapshots.push(snap), driver.source)
    const tripA = rawTrip({ id: 'trip-a', name: 'User A Private Trip', createdBy: 'uid-user-a', memberIds: ['uid-user-a'] })
    driver.emitOwner('uid-user-a', [tripA])
    driver.emitMember('uid-user-a', [tripA])
    driver.emitMembers('trip-a', [rawMember({ id: 'uid-user-a', userId: 'uid-user-a', name: 'Alice' })])
    driver.emitStops('trip-a', [{ id: 'a1', name: 'Mumbai', order: 0 }, { id: 'a2', name: 'Pune', order: 1 }])
    driver.emitExpenses('trip-a', [])
    driver.emitSettlements('trip-a', [])
    expect(userASnapshots[userASnapshots.length - 1]?.trips.map((t) => t.id)).toEqual(['trip-a'])

    // Switch account: clean up A and subscribe B
    unsubA()
    const unsubB = subscribeToLiveDashboard('uid-user-b', (snap) => userBSnapshots.push(snap), driver.source)

    driver.emitOwner('uid-user-b', [])
    driver.emitMember('uid-user-b', [])

    const latestB = userBSnapshots[userBSnapshots.length - 1]!
    expect(latestB.loading).toBe(false)
    expect(latestB.trips).toEqual([])
    expect(latestB.balances).toEqual([])

    unsubB()
  })

  it('resolves authenticated user first name cleanly from profile, auth displayName, or email without hardcoded fallbacks', () => {
    expect(resolveFirstName({ displayName: 'Aarav Sharma' }, { displayName: 'Old', email: 'a@b.com' })).toBe('Aarav')
    expect(resolveFirstName(null, { displayName: 'Diya Patel', email: 'd@b.com' })).toBe('Diya')
    expect(resolveFirstName(null, { displayName: null, email: 'rohan.mehta@example.com' })).toBe('Rohan')
    expect(resolveFirstName(null, null)).toBe('')
  })
})
