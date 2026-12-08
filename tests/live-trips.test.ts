import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import {
  mapLiveTripDoc,
  subscribeToLiveTrips,
  type LiveTripSnapshotDoc,
  type LiveTripsQueryError,
  type LiveTripsQuerySource,
  type LiveTripsState,
} from '@/lib/dashboard/live-trips-state'
import { toTripCardView } from '@/lib/dashboard/trips'
import {
  isValidAuthUid,
  planTripMembershipRepair,
  sanitizeMemberIds,
} from '@/lib/trips/membership-repair'

function createMockTripsSource() {
  let ownerDataCb: ((docs: LiveTripSnapshotDoc[]) => void) | null = null
  let ownerErrCb: ((error: LiveTripsQueryError) => void) | null = null
  let memberDataCb: ((docs: LiveTripSnapshotDoc[]) => void) | null = null
  let memberErrCb: ((error: LiveTripsQueryError) => void) | null = null
  const unsubOwner = vi.fn()
  const unsubMember = vi.fn()
  const subscribedUids: { owner: string[]; member: string[] } = { owner: [], member: [] }

  const source: LiveTripsQuerySource = {
    subscribeOwnerTrips(uid, onData, onError) {
      subscribedUids.owner.push(uid)
      ownerDataCb = onData
      ownerErrCb = onError
      return unsubOwner
    },
    subscribeMemberTrips(uid, onData, onError) {
      subscribedUids.member.push(uid)
      memberDataCb = onData
      memberErrCb = onError
      return unsubMember
    },
  }

  return {
    source,
    subscribedUids,
    unsubOwner,
    unsubMember,
    emitOwner: (docs: LiveTripSnapshotDoc[]) => ownerDataCb?.(docs),
    emitOwnerError: (error: LiveTripsQueryError) => ownerErrCb?.(error),
    emitMember: (docs: LiveTripSnapshotDoc[]) => memberDataCb?.(docs),
    emitMemberError: (error: LiveTripsQueryError) => memberErrCb?.(error),
  }
}

function makeTripDoc(id: string, overrides: Record<string, unknown> = {}): LiveTripSnapshotDoc {
  return {
    id,
    data: {
      name: `Trip ${id}`,
      origin: 'Delhi',
      destination: 'Jaipur',
      startDate: '2026-12-10',
      endDate: '2026-12-15',
      baseCurrency: 'INR',
      status: 'active',
      route: ['Delhi', 'Jaipur'],
      memberIds: ['uid-a', 'uid-b'],
      memberCount: 2,
      itineraryStatus: 'confirmed',
      ...overrides,
    },
  }
}

describe('LiveTripsSection dual-query state controller', () => {
  const TODAY = '2026-12-08'

  it('merges and deduplicates owner-created and joined trips without flashing empty state prematurely', () => {
    const mock = createMockTripsSource()
    const states: LiveTripsState[] = []

    const unsubscribe = subscribeToLiveTrips({
      source: mock.source,
      uid: 'uid-b',
      resolvedName: 'Riya Sen',
      today: TODAY,
      onChange: (next) => states.push(next),
    })

    expect(mock.subscribedUids).toEqual({ owner: ['uid-b'], member: ['uid-b'] })

    // Owner query resolves first with 0 trips for a user who only joined trips.
    // Loading must remain true until the joined-trips query also settles.
    mock.emitOwner([])
    expect(states).toHaveLength(1)
    expect(states[0].loading).toBe(true)
    expect(states[0].trips).toHaveLength(0)

    // Joined query resolves with two trips (including one overlapping with a later owner update).
    mock.emitMember([
      makeTripDoc('trip-joined', { name: 'Spiti Joined Trip', startDate: '2026-12-07', endDate: '2026-12-12' }),
      makeTripDoc('trip-shared', { name: 'Shared Roadtrip', startDate: '2026-12-20', endDate: '2026-12-25' }),
    ])
    expect(states[1].loading).toBe(false)
    expect(states[1].error).toBe('')
    expect(states[1].trips.map((t) => t.id)).toEqual(['trip-joined', 'trip-shared'])

    // Owner query later returns the overlapping trip -> deduplicated cleanly.
    mock.emitOwner([
      makeTripDoc('trip-shared', { name: 'Shared Roadtrip', startDate: '2026-12-20', endDate: '2026-12-25' }),
      makeTripDoc('trip-owned', { name: 'Owned Kerala Trip', startDate: '2026-12-14', endDate: '2026-12-18' }),
    ])
    const latest = states[states.length - 1]
    expect(latest.trips.map((t) => t.id)).toEqual(['trip-joined', 'trip-owned', 'trip-shared'])
    expect(new Set(latest.trips.map((t) => t.id)).size).toBe(3)

    unsubscribe()
    expect(mock.unsubOwner).toHaveBeenCalledTimes(1)
    expect(mock.unsubMember).toHaveBeenCalledTimes(1)
  })

  it('preserves owner-created trips and clearly reports permission errors if the joined-trips query fails', () => {
    const mock = createMockTripsSource()
    const states: LiveTripsState[] = []

    const unsubscribe = subscribeToLiveTrips({
      source: mock.source,
      uid: 'uid-owner',
      resolvedName: 'Aman Verma',
      today: TODAY,
      onChange: (next) => states.push(next),
    })

    mock.emitOwner([makeTripDoc('trip-owned', { name: 'Owner Trip' })])
    mock.emitMemberError({
      code: 'permission-denied',
      message: 'Missing or insufficient permissions.',
    })

    const afterError = states[states.length - 1]
    expect(afterError.loading).toBe(false)
    expect(afterError.trips.map((t) => t.id)).toEqual(['trip-owned'])
    expect(afterError.memberError).toContain('permissions')
    expect(afterError.error).toContain('joined')
    expect(afterError.ownerError).toBe('')

    // Further owner updates do NOT suppress the member permission error.
    mock.emitOwner([
      makeTripDoc('trip-owned', { name: 'Owner Trip' }),
      makeTripDoc('trip-owned-2', { name: 'Second Owner Trip' }),
    ])
    expect(states[states.length - 1].trips).toHaveLength(2)
    expect(states[states.length - 1].error).toContain('permissions')

    // If the joined query later recovers, the member error clears cleanly.
    mock.emitMember([makeTripDoc('trip-joined', { name: 'Joined Goa Trip' })])
    const recovered = states[states.length - 1]
    expect(recovered.error).toBe('')
    expect(recovered.trips).toHaveLength(3)

    unsubscribe()
  })

  it('ignores late snapshots after cleanup / account switch', () => {
    const mock = createMockTripsSource()
    const states: LiveTripsState[] = []

    const unsubscribe = subscribeToLiveTrips({
      source: mock.source,
      uid: 'uid-a',
      resolvedName: 'User A',
      today: TODAY,
      onChange: (next) => states.push(next),
    })

    unsubscribe()
    mock.emitOwner([makeTripDoc('trip-stale')])
    mock.emitMember([makeTripDoc('trip-stale-2')])
    mock.emitMemberError({ code: 'permission-denied', message: 'Denied' })

    expect(states).toHaveLength(0)
    expect(mock.unsubOwner).toHaveBeenCalledTimes(1)
    expect(mock.unsubMember).toHaveBeenCalledTimes(1)
  })

  it('maps closed trips, route fallbacks, and safe non-demo cover fallbacks accurately', () => {
    const closedTrip = mapLiveTripDoc(
      makeTripDoc('trip-closed', {
        status: 'closed',
        startDate: '2026-12-20',
        endDate: '2026-12-25',
        route: [],
        cover: null,
        origin: 'Mumbai',
        destination: 'Goa',
        memberIds: ['uid-a', 'uid-b', 'uid-c'],
        memberCount: undefined,
      }),
      'uid-b',
      'Riya Sen',
    )

    expect(closedTrip).not.toBeNull()
    expect(closedTrip!.status).toBe('closed')
    expect(closedTrip!.route).toEqual(['Mumbai', 'Goa'])
    expect(closedTrip!.cover.src).toBe('/images/empty-journal.png')
    expect(closedTrip!.memberCount).toBe(3)

    const card = toTripCardView(closedTrip!, TODAY)
    expect(card.phase).toBe('completed')
    expect(card.travellerCount).toBe(3)
  })
})

describe('Legacy trip membership repair planner', () => {
  it('validates Firebase Auth UIDs and rejects emails, handles, and blanks', () => {
    expect(isValidAuthUid('uid_abc123XYZ')).toBe(true)
    expect(isValidAuthUid('riya@example.com')).toBe(false)
    expect(isValidAuthUid('@riya_4k8p')).toBe(false)
    expect(isValidAuthUid('   ')).toBe(false)
    expect(isValidAuthUid('uid/with/slash')).toBe(false)

    const sanitized = sanitizeMemberIds(['uid-a', 'riya@example.com', '@kabir', 'uid-a', 'uid-b'])
    expect(sanitized.wasArray).toBe(true)
    expect(sanitized.validIds).toEqual(['uid-a', 'uid-b'])
    expect(sanitized.invalidEntries).toEqual(['riya@example.com', '@kabir'])
  })

  it('repairs legacy trips missing memberIds while preserving former members and excluding pending invitees', () => {
    const plan = planTripMembershipRepair(
      {
        id: 'trip-legacy-1',
        createdBy: 'uid-admin',
        memberIds: undefined,
        memberCount: 1,
      },
      [
        { id: 'uid-admin', userId: 'uid-admin', role: 'admin', status: 'joined' },
        { id: 'uid-joined', userId: 'uid-joined', role: 'member', status: 'joined' },
        { id: 'uid-former', userId: 'uid-former', role: 'member', status: 'left' },
        { id: 'uid-pending', userId: 'uid-pending', role: 'member', status: 'pending-invite' },
      ],
    )

    expect(plan.needsRepair).toBe(true)
    expect(plan.nextMemberIds).toEqual(['uid-admin', 'uid-joined', 'uid-former'])
    expect(plan.nextMemberIds).not.toContain('uid-pending')
    expect(plan.nextMemberCount).toBe(2)
    expect(plan.addedMemberIds).toEqual(['uid-admin', 'uid-joined', 'uid-former'])
  })

  it('strips corrupted email/handle entries and pending invitees from memberIds without dropping valid historical members', () => {
    const plan = planTripMembershipRepair(
      {
        id: 'trip-legacy-2',
        createdBy: 'uid-admin',
        memberIds: ['uid-admin', 'user@example.com', '@handle_1', 'uid-pending', 'uid-historical'],
        memberCount: 5,
      },
      [
        { id: 'uid-admin', userId: 'uid-admin', role: 'admin', status: 'joined' },
        { id: 'uid-pending', userId: 'uid-pending', role: 'member', status: 'pending-invite' },
      ],
    )

    expect(plan.needsRepair).toBe(true)
    expect(plan.nextMemberIds).toEqual(['uid-admin', 'uid-historical'])
    expect(plan.invalidEntriesRemoved).toEqual(['user@example.com', '@handle_1'])
    expect(plan.nextMemberCount).toBe(1)
  })

  it('reports no repair needed for an already consistent trip', () => {
    const plan = planTripMembershipRepair(
      {
        id: 'trip-healthy',
        createdBy: 'uid-admin',
        memberIds: ['uid-admin', 'uid-member', 'uid-former'],
        memberCount: 2,
      },
      [
        { id: 'uid-admin', userId: 'uid-admin', role: 'admin', status: 'joined' },
        { id: 'uid-member', userId: 'uid-member', role: 'member', status: 'joined' },
        { id: 'uid-former', userId: 'uid-former', role: 'member', status: 'left' },
      ],
    )

    expect(plan.needsRepair).toBe(false)
    expect(plan.nextMemberIds).toEqual(['uid-admin', 'uid-member', 'uid-former'])
    expect(plan.nextMemberCount).toBe(2)
  })
})

describe('Firestore rules & deployment configuration invariants', () => {
  const rootDir = path.resolve(__dirname, '..')
  const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8')
  const firebaseJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'firebase.json'), 'utf8'))

  it('maps firestore.rules in firebase.json', () => {
    expect(firebaseJson.firestore?.rules).toBe('firestore.rules')
  })

  it('keeps owner-created and joined-member trip list rules independently and directly provable without broad list access', () => {
    expect(rulesText).toMatch(/allow list:\s*if signedIn\(\)\s*&&\s*resource\.data\.createdBy == request\.auth\.uid;/)
    expect(rulesText).toMatch(/allow list:\s*if signedIn\(\)\s*&&\s*request\.auth\.uid in resource\.data\.memberIds;/)
    expect(rulesText).not.toMatch(/allow list:\s*if signedIn\(\);/)
    expect(rulesText).not.toMatch(/allow read:\s*if signedIn\(\);/)
    expect(rulesText).toContain('request.resource.data.memberIds.hasAll(resource.data.memberIds)')
  })
})
