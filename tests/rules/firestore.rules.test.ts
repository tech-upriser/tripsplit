import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from 'vitest'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const rulesSource = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8')

const PROJECT_ID = 'tripsplit-rules-test'
const TRIP_ID = 'trip-rajasthan'
const CLOSED_TRIP_ID = 'trip-closed'
const INVITE_CODE = 'RJ24XQ'
const CLOSED_INVITE_CODE = 'CL99ZZ'

const ADMIN_UID = 'uid-admin'
const MEMBER_UID = 'uid-member'
const MEMBER2_UID = 'uid-member-2'
const FORMER_UID = 'uid-former'
const PENDING_UID = 'uid-pending'
const OUTSIDER_UID = 'uid-outsider'
const NEW_JOINER_UID = 'uid-new-joiner'

let testEnv: RulesTestEnvironment

function parseEmulatorHost() {
  const raw = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'
  const lastColon = raw.lastIndexOf(':')
  const host = raw.slice(0, lastColon) || '127.0.0.1'
  const port = Number(raw.slice(lastColon + 1)) || 8080
  return { host, port }
}

async function seedBaseFixtures() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const createdAt = Timestamp.fromDate(new Date('2026-12-01T08:00:00.000Z'))

    await setDoc(doc(db, 'trips', TRIP_ID), {
      name: 'Rajasthan Roadtrip',
      origin: 'Jaipur',
      destination: 'Udaipur',
      startDate: '2026-12-01',
      endDate: '2026-12-07',
      baseCurrency: 'INR',
      description: 'Winter desert circuit',
      cover: null,
      route: ['Jaipur', 'Jodhpur', 'Udaipur'],
      plannedInviteEmails: ['pending@example.com'],
      inviteCode: INVITE_CODE,
      memberIds: [ADMIN_UID, MEMBER_UID, MEMBER2_UID, FORMER_UID],
      createdBy: ADMIN_UID,
      createdByName: 'Aman Verma',
      createdByEmail: 'aman@example.com',
      status: 'active',
      itineraryStatus: 'draft',
      memberCount: 3,
      planVersion: 0,
      createdAt,
      updatedAt: createdAt,
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'stops', 'stop-jaipur'), {
      id: 'stop-jaipur',
      name: 'Jaipur',
      order: 0,
      modeToNext: 'car',
    })
    await setDoc(doc(db, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'), {
      id: 'stop-jodhpur',
      name: 'Jodhpur',
      order: 1,
      modeToNext: 'bus',
    })
    await setDoc(doc(db, 'trips', TRIP_ID, 'stops', 'stop-udaipur'), {
      id: 'stop-udaipur',
      name: 'Udaipur',
      order: 2,
    })

    await setDoc(doc(db, 'inviteCodes', INVITE_CODE), {
      tripId: TRIP_ID,
      createdBy: ADMIN_UID,
      createdAt,
      status: 'active',
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'members', ADMIN_UID), {
      userId: ADMIN_UID,
      name: 'Aman Verma',
      email: 'aman@example.com',
      role: 'admin',
      status: 'joined',
      joinedAt: createdAt,
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'members', MEMBER_UID), {
      userId: MEMBER_UID,
      name: 'Riya Sen',
      email: 'riya@example.com',
      role: 'member',
      status: 'joined',
      joinedAt: createdAt,
      inviteCode: INVITE_CODE,
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'members', MEMBER2_UID), {
      userId: MEMBER2_UID,
      name: 'Kabir Nair',
      email: 'kabir@example.com',
      role: 'member',
      status: 'joined',
      joinedAt: createdAt,
      inviteCode: INVITE_CODE,
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'members', FORMER_UID), {
      userId: FORMER_UID,
      name: 'Neha Joshi',
      email: 'neha@example.com',
      role: 'member',
      status: 'left',
      joinedAt: createdAt,
      leftAt: Timestamp.fromDate(new Date('2026-12-03T12:00:00.000Z')),
      updatedAt: Timestamp.fromDate(new Date('2026-12-03T12:00:00.000Z')),
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'members', PENDING_UID), {
      userId: PENDING_UID,
      name: 'Pending Guest',
      email: 'pending@example.com',
      role: 'member',
      status: 'pending-invite',
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-seed'), {
      id: 'exp-seed',
      title: 'Hotel booking',
      amountMinor: 600_000,
      currency: 'INR',
      category: 'stay',
      paidByMemberId: MEMBER_UID,
      date: '2026-12-02',
      incurredAt: Timestamp.fromDate(new Date('2026-12-02T12:00:00.000Z')),
      splitType: 'equal',
      splits: [
        { memberId: ADMIN_UID, amountMinor: 300_000 },
        { memberId: MEMBER_UID, amountMinor: 300_000 },
      ],
      participantIds: [ADMIN_UID, MEMBER_UID],
      includedMemberIdsOverride: [],
      notes: 'Paid at check-in',
      createdBy: MEMBER_UID,
      createdAt,
      updatedBy: MEMBER_UID,
      updatedAt: createdAt,
    })

    await setDoc(doc(db, 'trips', TRIP_ID, 'settlements', 'set-seed'), {
      id: 'set-seed',
      fromMemberId: ADMIN_UID,
      toMemberId: MEMBER_UID,
      amountMinor: 150_000,
      currency: 'INR',
      date: '2026-12-03',
      status: 'recorded',
      createdBy: MEMBER_UID,
      updatedBy: MEMBER_UID,
      createdAt,
      updatedAt: createdAt,
    })

    // Closed trip for immutability tests
    await setDoc(doc(db, 'trips', CLOSED_TRIP_ID), {
      name: 'Completed Goa Trip',
      origin: 'Mumbai',
      destination: 'Goa',
      startDate: '2026-10-01',
      endDate: '2026-10-04',
      baseCurrency: 'INR',
      description: '',
      cover: null,
      route: ['Mumbai', 'Goa'],
      plannedInviteEmails: [],
      inviteCode: CLOSED_INVITE_CODE,
      memberIds: [ADMIN_UID, MEMBER_UID],
      createdBy: ADMIN_UID,
      createdByName: 'Aman Verma',
      createdByEmail: 'aman@example.com',
      status: 'closed',
      itineraryStatus: 'final',
      memberCount: 2,
      planVersion: 0,
      createdAt,
      updatedAt: createdAt,
    })

    await setDoc(doc(db, 'trips', CLOSED_TRIP_ID, 'stops', 'stop-mumbai'), {
      id: 'stop-mumbai',
      name: 'Mumbai',
      order: 0,
      modeToNext: 'car',
    })
    await setDoc(doc(db, 'trips', CLOSED_TRIP_ID, 'stops', 'stop-goa'), {
      id: 'stop-goa',
      name: 'Goa',
      order: 1,
    })

    await setDoc(doc(db, 'inviteCodes', CLOSED_INVITE_CODE), {
      tripId: CLOSED_TRIP_ID,
      createdBy: ADMIN_UID,
      createdAt,
      status: 'active',
    })

    await setDoc(doc(db, 'trips', CLOSED_TRIP_ID, 'members', ADMIN_UID), {
      userId: ADMIN_UID,
      name: 'Aman Verma',
      email: 'aman@example.com',
      role: 'admin',
      status: 'joined',
      joinedAt: createdAt,
    })

    await setDoc(doc(db, 'trips', CLOSED_TRIP_ID, 'members', MEMBER_UID), {
      userId: MEMBER_UID,
      name: 'Riya Sen',
      email: 'riya@example.com',
      role: 'member',
      status: 'joined',
      joinedAt: createdAt,
      inviteCode: CLOSED_INVITE_CODE,
    })
  })
}

function validExpensePayload(expenseId: string, actorUid: string, overrides: string[] = []) {
  return {
    id: expenseId,
    title: 'Dinner in Udaipur',
    amountMinor: 240_000,
    currency: 'INR',
    category: 'food',
    paidByMemberId: actorUid,
    date: '2026-12-03',
    incurredAt: Timestamp.fromDate(new Date('2026-12-03T19:00:00.000Z')),
    splitType: 'equal',
    splits: [
      { memberId: ADMIN_UID, amountMinor: 120_000 },
      { memberId: MEMBER_UID, amountMinor: 120_000 },
    ],
    participantIds: [ADMIN_UID, MEMBER_UID],
    includedMemberIdsOverride: overrides,
    notes: '',
    createdBy: actorUid,
    createdAt: serverTimestamp(),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  }
}

function validSettlementPayload(settlementId: string, actorUid: string) {
  return {
    id: settlementId,
    fromMemberId: ADMIN_UID,
    toMemberId: MEMBER_UID,
    amountMinor: 100_000,
    currency: 'INR',
    date: '2026-12-04',
    status: 'recorded',
    createdBy: actorUid,
    updatedBy: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
}

describe('TripSplit Firestore security rules', () => {
  beforeAll(async () => {
    const { host, port } = parseEmulatorHost()
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host,
        port,
        rules: rulesSource,
      },
    })
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
    await seedBaseFixtures()
  })

  afterEach(async () => {
    await testEnv.clearFirestore()
  })

  afterAll(async () => {
    await testEnv.cleanup()
  })

  describe('Authentication and trip access', () => {
    it('blocks unauthenticated users from reading private trip data', async () => {
      const db = testEnv.unauthenticatedContext().firestore()
      await assertFails(getDoc(doc(db, 'trips', TRIP_ID)))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'expenses')))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'settlements')))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'members')))
    })

    it('allows the trip admin and active members to read their trip and subcollections', async () => {
      for (const uid of [ADMIN_UID, MEMBER_UID]) {
        const db = testEnv.authenticatedContext(uid).firestore()
        await assertSucceeds(getDoc(doc(db, 'trips', TRIP_ID)))
        await assertSucceeds(getDocs(collection(db, 'trips', TRIP_ID, 'members')))
        await assertSucceeds(getDocs(collection(db, 'trips', TRIP_ID, 'expenses')))
        await assertSucceeds(getDocs(collection(db, 'trips', TRIP_ID, 'settlements')))
      }
    })

    it('allows the exact dashboard query for trips containing the signed-in member UID', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const memberTrips = await assertSucceeds(
        getDocs(query(
          collection(memberDb, 'trips'),
          where('memberIds', 'array-contains', MEMBER_UID),
        )),
      )
      const memberTripIds = new Set(memberTrips.docs.map((trip) => trip.id))
      if (!memberTripIds.has(TRIP_ID) || !memberTripIds.has(CLOSED_TRIP_ID)) {
        throw new Error('The joined-trip query did not return both trips containing this member UID.')
      }

      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const ownerTrips = await assertSucceeds(
        getDocs(query(collection(adminDb, 'trips'), where('createdBy', '==', ADMIN_UID))),
      )
      if (!ownerTrips.docs.some((trip) => trip.id === TRIP_ID)) {
        throw new Error('The owner-created trips query did not return the expected trip.')
      }

      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      const outsiderTrips = await assertSucceeds(
        getDocs(query(
          collection(outsiderDb, 'trips'),
          where('memberIds', 'array-contains', OUTSIDER_UID),
        )),
      )
      if (outsiderTrips.docs.length !== 0) {
        throw new Error('The outsider query unexpectedly returned a private trip.')
      }
    })

    it('prevents non-members from reading another group private trip even when an active invite exists', async () => {
      const db = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      await assertFails(getDoc(doc(db, 'trips', TRIP_ID)))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'members')))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'expenses')))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'settlements')))
    })

    it('allows former members to read historical data but denies new writes', async () => {
      const db = testEnv.authenticatedContext(FORMER_UID).firestore()
      await assertSucceeds(getDoc(doc(db, 'trips', TRIP_ID)))
      await assertSucceeds(getDocs(collection(db, 'trips', TRIP_ID, 'expenses')))
      await assertSucceeds(getDocs(collection(db, 'trips', TRIP_ID, 'settlements')))

      const batch = writeBatch(db)
      batch.set(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-former'), validExpensePayload('exp-former', FORMER_UID))
      batch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(batch.commit())
    })

    it('prevents pending invitees from reading private subcollections or creating expenses and settlements', async () => {
      const db = testEnv.authenticatedContext(PENDING_UID).firestore()
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'expenses')))
      await assertFails(getDocs(collection(db, 'trips', TRIP_ID, 'settlements')))

      const expBatch = writeBatch(db)
      expBatch.set(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-pending'), validExpensePayload('exp-pending', PENDING_UID))
      expBatch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(expBatch.commit())

      const setBatch = writeBatch(db)
      setBatch.set(doc(db, 'trips', TRIP_ID, 'settlements', 'set-pending'), validSettlementPayload('set-pending', PENDING_UID))
      setBatch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(setBatch.commit())
    })
  })

  describe('Trip settings and shared itinerary', () => {
    it('allows a new trip batch to create its first stops with the Admin membership', async () => {
      const db = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      const tripId = 'trip-created-with-initial-stops'
      const inviteCode = 'NW24QX'
      const batch = writeBatch(db)

      batch.set(doc(db, 'trips', tripId), {
        name: 'Patna to Gaya',
        origin: 'Patna',
        destination: 'Gaya',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
        baseCurrency: 'INR',
        description: '',
        cover: null,
        route: ['Patna', 'Gaya'],
        inviteCode,
        memberIds: [NEW_JOINER_UID],
        createdBy: NEW_JOINER_UID,
        createdByName: 'Meera',
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        planVersion: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      batch.set(doc(db, 'trips', tripId, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera',
        tripSplitId: '@meera_7m2q',
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })
      batch.set(doc(db, 'inviteCodes', inviteCode), {
        tripId,
        createdBy: NEW_JOINER_UID,
        createdAt: serverTimestamp(),
        status: 'active',
      })
      batch.set(doc(db, 'trips', tripId, 'stops', 'stop-patna'), {
        id: 'stop-patna',
        name: 'Patna',
        order: 100,
        modeToNext: 'train',
      })
      batch.set(doc(db, 'trips', tripId, 'stops', 'stop-gaya'), {
        id: 'stop-gaya',
        name: 'Gaya',
        order: 200,
      })

      await assertSucceeds(batch.commit())
    })

    it('allows any active member to update trip details but blocks currency changes', async () => {
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      await assertSucceeds(updateDoc(doc(adminDb, 'trips', TRIP_ID), {
        name: 'Rajasthan Roadtrip Updated',
        origin: 'Delhi',
        destination: 'Jaisalmer',
        startDate: '2026-12-02',
        endDate: '2026-12-08',
        description: 'Updated group plan',
        route: ['Delhi', 'Ajmer', 'Jaisalmer'],
        planVersion: 1,
        updatedAt: serverTimestamp(),
      }))

      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertSucceeds(updateDoc(doc(memberDb, 'trips', TRIP_ID), {
        name: 'Collaborative member edit',
        planVersion: 2,
        updatedAt: serverTimestamp(),
      }))
      await assertFails(updateDoc(doc(adminDb, 'trips', TRIP_ID), {
        baseCurrency: 'USD',
        planVersion: 3,
        updatedAt: serverTimestamp(),
      }))
    })

    it('allows only the Admin to close and reopen a trip', async () => {
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const tripRef = doc(adminDb, 'trips', TRIP_ID)
      await assertSucceeds(updateDoc(tripRef, {
        status: 'closed',
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      await assertSucceeds(updateDoc(tripRef, {
        status: 'active',
        closedAt: null,
        updatedAt: serverTimestamp(),
      }))

      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(updateDoc(doc(memberDb, 'trips', TRIP_ID), {
        status: 'closed',
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
    })

    it('rejects trip detail edits after the trip has been closed', async () => {
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      await assertFails(updateDoc(doc(adminDb, 'trips', CLOSED_TRIP_ID), {
        name: 'A closed trip should not be editable',
        updatedAt: serverTimestamp(),
      }))
    })

    it('allows any active member to add and reorder a stop with an atomic route update', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const batch = writeBatch(memberDb)
      batch.set(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-ajmer'), {
        id: 'stop-ajmer',
        name: 'Ajmer',
        order: 1,
        modeToNext: 'train',
      })
      batch.update(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'), { order: 2 })
      batch.update(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-udaipur'), { order: 3 })
      batch.update(doc(memberDb, 'trips', TRIP_ID), {
        route: ['Jaipur', 'Ajmer', 'Jodhpur', 'Udaipur'],
        planVersion: 1,
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(batch.commit())
    })

    it('allows active members to edit and remove stops only when the trip version is updated atomically', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const batch = writeBatch(memberDb)
      batch.update(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-jaipur'), {
        modeToNext: 'train',
        notes: 'Take the morning train',
      })
      batch.delete(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'))
      batch.update(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-udaipur'), { order: 1 })
      batch.update(doc(memberDb, 'trips', TRIP_ID), {
        route: ['Jaipur', 'Udaipur'],
        planVersion: 1,
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(batch.commit())
    })

    it('blocks outsiders, unpaired stop writes, and closed-trip itinerary changes', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const memberBatch = writeBatch(memberDb)
      memberBatch.update(doc(memberDb, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'), { name: 'Member edit' })
      memberBatch.update(doc(memberDb, 'trips', TRIP_ID), {
        planVersion: 1,
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(memberBatch.commit())

      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      const outsiderBatch = writeBatch(outsiderDb)
      outsiderBatch.update(doc(outsiderDb, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'), { name: 'Outsider edit' })
      outsiderBatch.update(doc(outsiderDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(outsiderBatch.commit())

      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      await assertFails(updateDoc(doc(adminDb, 'trips', TRIP_ID, 'stops', 'stop-jodhpur'), {
        notes: 'Missing matching trip version bump',
      }))

      const closedBatch = writeBatch(adminDb)
      closedBatch.update(doc(adminDb, 'trips', CLOSED_TRIP_ID, 'stops', 'stop-goa'), { notes: 'Closed trip edit' })
      closedBatch.update(doc(adminDb, 'trips', CLOSED_TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(closedBatch.commit())
    })
  })

  describe('Expense permissions', () => {
    it('allows an active member to create a valid expense with atomic trip version update', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const batch = writeBatch(db)
      batch.set(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-valid'), validExpensePayload('exp-valid', MEMBER_UID))
      batch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(batch.commit())
      const tripAfterExpense = await getDoc(doc(db, 'trips', TRIP_ID))
      if (tripAfterExpense.data()?.planVersion !== 0) {
        throw new Error('An expense update must not advance the shared planning revision.')
      }
    })

    it('rejects expense writes that omit the atomic trip version update', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(
        setDoc(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-no-bump'), validExpensePayload('exp-no-bump', MEMBER_UID)),
      )
      await assertFails(
        updateDoc(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-seed'), {
          title: 'Sneaky edit without version bump',
          updatedBy: MEMBER_UID,
          updatedAt: serverTimestamp(),
        }),
      )
      await assertFails(deleteDoc(doc(db, 'trips', TRIP_ID, 'expenses', 'exp-seed')))
    })

    it('rejects invalid expense documents', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()

      const badCases = [
        { ...validExpensePayload('exp-bad-1', MEMBER_UID), amountMinor: 0 },
        { ...validExpensePayload('exp-bad-2', MEMBER_UID), currency: 'USD' },
        { ...validExpensePayload('exp-bad-3', MEMBER_UID), title: '' },
        { ...validExpensePayload('exp-bad-4', MEMBER_UID), date: 'not-a-date' },
        { ...validExpensePayload('exp-bad-5', MEMBER_UID), paidByMemberId: OUTSIDER_UID },
      ]

      for (const payload of badCases) {
        const batch = writeBatch(db)
        batch.set(doc(db, 'trips', TRIP_ID, 'expenses', payload.id), payload)
        batch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
        await assertFails(batch.commit())
      }
    })

    it('allows only the expense creator or trip admin to edit or delete an expense', async () => {
      // Another ordinary member cannot edit or delete MEMBER_UID's expense
      const otherDb = testEnv.authenticatedContext(MEMBER2_UID).firestore()
      const badEdit = writeBatch(otherDb)
      badEdit.update(doc(otherDb, 'trips', TRIP_ID, 'expenses', 'exp-seed'), {
        title: 'Unauthorized edit',
        updatedBy: MEMBER2_UID,
        updatedAt: serverTimestamp(),
      })
      badEdit.update(doc(otherDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(badEdit.commit())

      const badDelete = writeBatch(otherDb)
      badDelete.delete(doc(otherDb, 'trips', TRIP_ID, 'expenses', 'exp-seed'))
      badDelete.update(doc(otherDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(badDelete.commit())

      // Creator can edit
      const creatorDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const okEdit = writeBatch(creatorDb)
      okEdit.update(doc(creatorDb, 'trips', TRIP_ID, 'expenses', 'exp-seed'), {
        title: 'Hotel booking (updated)',
        updatedBy: MEMBER_UID,
        updatedAt: serverTimestamp(),
      })
      okEdit.update(doc(creatorDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(okEdit.commit())

      // Admin can delete
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const okDelete = writeBatch(adminDb)
      okDelete.delete(doc(adminDb, 'trips', TRIP_ID, 'expenses', 'exp-seed'))
      okDelete.update(doc(adminDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(okDelete.commit())
    })

    it('prevents non-admins from setting or changing admin-only participant overrides', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const nonAdminCreate = writeBatch(memberDb)
      nonAdminCreate.set(
        doc(memberDb, 'trips', TRIP_ID, 'expenses', 'exp-override'),
        validExpensePayload('exp-override', MEMBER_UID, [MEMBER_UID]),
      )
      nonAdminCreate.update(doc(memberDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(nonAdminCreate.commit())

      const nonAdminUpdate = writeBatch(memberDb)
      nonAdminUpdate.update(doc(memberDb, 'trips', TRIP_ID, 'expenses', 'exp-seed'), {
        includedMemberIdsOverride: [ADMIN_UID],
        updatedBy: MEMBER_UID,
        updatedAt: serverTimestamp(),
      })
      nonAdminUpdate.update(doc(memberDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(nonAdminUpdate.commit())

      // Admin succeeds
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const adminCreate = writeBatch(adminDb)
      adminCreate.set(
        doc(adminDb, 'trips', TRIP_ID, 'expenses', 'exp-admin-override'),
        validExpensePayload('exp-admin-override', ADMIN_UID, [MEMBER_UID]),
      )
      adminCreate.update(doc(adminDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(adminCreate.commit())
    })

    it('rejects expense mutations on closed trips', async () => {
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const batch = writeBatch(adminDb)
      batch.set(
        doc(adminDb, 'trips', CLOSED_TRIP_ID, 'expenses', 'exp-closed'),
        validExpensePayload('exp-closed', ADMIN_UID),
      )
      batch.update(doc(adminDb, 'trips', CLOSED_TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(batch.commit())
    })
  })

  describe('Settlement permissions', () => {
    it('accepts valid settlement writes with atomic trip version update', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const batch = writeBatch(db)
      batch.set(
        doc(db, 'trips', TRIP_ID, 'settlements', 'set-valid'),
        validSettlementPayload('set-valid', MEMBER_UID),
      )
      batch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(batch.commit())
    })

    it('rejects settlement create and void writes without atomic trip version update', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(
        setDoc(doc(db, 'trips', TRIP_ID, 'settlements', 'set-no-bump'), validSettlementPayload('set-no-bump', MEMBER_UID)),
      )
      await assertFails(
        updateDoc(doc(db, 'trips', TRIP_ID, 'settlements', 'set-seed'), {
          status: 'voided',
          voidedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: MEMBER_UID,
        }),
      )
    })

    it('rejects settlement creation by non-members and former members', async () => {
      for (const uid of [OUTSIDER_UID, FORMER_UID]) {
        const db = testEnv.authenticatedContext(uid).firestore()
        const batch = writeBatch(db)
        batch.set(
          doc(db, 'trips', TRIP_ID, 'settlements', `set-${uid}`),
          validSettlementPayload(`set-${uid}`, uid),
        )
        batch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
        await assertFails(batch.commit())
      }
    })

    it('allows only the settlement creator or admin to void a settlement', async () => {
      // Unrelated member fails
      const otherDb = testEnv.authenticatedContext(MEMBER2_UID).firestore()
      const badVoid = writeBatch(otherDb)
      badVoid.update(doc(otherDb, 'trips', TRIP_ID, 'settlements', 'set-seed'), {
        status: 'voided',
        voidedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: MEMBER2_UID,
      })
      badVoid.update(doc(otherDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(badVoid.commit())

      // Admin succeeds
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const okVoid = writeBatch(adminDb)
      okVoid.update(doc(adminDb, 'trips', TRIP_ID, 'settlements', 'set-seed'), {
        status: 'voided',
        voidedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: ADMIN_UID,
      })
      okVoid.update(doc(adminDb, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertSucceeds(okVoid.commit())
    })

    it('rejects invalid settlement changes and settlement deletion', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()

      // Self-transfer rejected
      const selfBatch = writeBatch(db)
      selfBatch.set(doc(db, 'trips', TRIP_ID, 'settlements', 'set-self'), {
        ...validSettlementPayload('set-self', MEMBER_UID),
        fromMemberId: MEMBER_UID,
        toMemberId: MEMBER_UID,
      })
      selfBatch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(selfBatch.commit())

      // Mutating amountMinor on existing settlement rejected
      const mutateBatch = writeBatch(db)
      mutateBatch.update(doc(db, 'trips', TRIP_ID, 'settlements', 'set-seed'), {
        amountMinor: 999_999,
        updatedAt: serverTimestamp(),
        updatedBy: MEMBER_UID,
      })
      mutateBatch.update(doc(db, 'trips', TRIP_ID), { updatedAt: serverTimestamp() })
      await assertFails(mutateBatch.commit())

      // Deleting settlement rejected
      await assertFails(deleteDoc(doc(db, 'trips', TRIP_ID, 'settlements', 'set-seed')))
    })
  })

  describe('Invite permissions', () => {
    it('allows retrieving a specific active invite code but blocks enumerating inviteCodes', async () => {
      const db = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      await assertSucceeds(getDoc(doc(db, 'inviteCodes', INVITE_CODE)))
      await assertFails(getDocs(collection(db, 'inviteCodes')))
    })

    it('blocks unauthorized users from creating or modifying invite records', async () => {
      const db = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      await assertFails(
        setDoc(doc(db, 'inviteCodes', 'HACK99'), {
          tripId: TRIP_ID,
          createdBy: OUTSIDER_UID,
          createdAt: serverTimestamp(),
          status: 'active',
        }),
      )
      await assertFails(updateDoc(doc(db, 'inviteCodes', INVITE_CODE), { status: 'revoked' }))
      await assertFails(deleteDoc(doc(db, 'inviteCodes', INVITE_CODE)))
    })

    it('allows joining once via valid invite code without email and rejects duplicate or email-leaking joins', async () => {
      const db = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()

      // Rejects invite-code join attempting to store email in shared member doc
      const leakyJoin = writeBatch(db)
      leakyJoin.set(doc(db, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        email: 'meera@example.com',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: INVITE_CODE,
      })
      leakyJoin.update(doc(db, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(leakyJoin.commit())

      const joinBatch = writeBatch(db)
      joinBatch.set(doc(db, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: INVITE_CODE,
      })
      joinBatch.update(doc(db, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(joinBatch.commit())

      // Attempting to join again fails
      const dupBatch = writeBatch(db)
      dupBatch.set(doc(db, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: INVITE_CODE,
      })
      dupBatch.update(doc(db, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(dupBatch.commit())
    })
  })

  describe('Membership permissions', () => {
    it('prevents users from modifying another member status', async () => {
      const db = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const batch = writeBatch(db)
      batch.update(doc(db, 'trips', TRIP_ID, 'members', MEMBER2_UID), {
        status: 'left',
        leftAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      batch.update(doc(db, 'trips', TRIP_ID), {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(batch.commit())
    })

    it('prevents regular members from granting themselves admin privileges', async () => {
      const joinerDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      const joinAsAdmin = writeBatch(joinerDb)
      joinAsAdmin.set(doc(joinerDb, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Attacker',
        tripSplitId: '@attacker_9k',
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: INVITE_CODE,
      })
      joinAsAdmin.update(doc(joinerDb, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(joinAsAdmin.commit())

      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(
        updateDoc(doc(memberDb, 'trips', TRIP_ID, 'members', MEMBER_UID), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        }),
      )
    })

    it('allows an active regular member to leave once and prevents former members from decrementing memberCount again', async () => {
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      const leaveBatch = writeBatch(memberDb)
      leaveBatch.update(doc(memberDb, 'trips', TRIP_ID, 'members', MEMBER_UID), {
        status: 'left',
        leftAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      leaveBatch.update(doc(memberDb, 'trips', TRIP_ID), {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(leaveBatch.commit())

      // Former member cannot decrement memberCount a second time
      await assertFails(
        updateDoc(doc(memberDb, 'trips', TRIP_ID), {
          memberCount: increment(-1),
          updatedAt: serverTimestamp(),
        }),
      )

      // Trip admin cannot leave via self-update
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const adminLeave = writeBatch(adminDb)
      adminLeave.update(doc(adminDb, 'trips', TRIP_ID, 'members', ADMIN_UID), {
        status: 'left',
        leftAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      adminLeave.update(doc(adminDb, 'trips', TRIP_ID), {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(adminLeave.commit())
    })
  })

  describe('Public profiles and privacy boundaries', () => {
    it('creates private users/{uid} and publicProfiles/{handle} atomically without leaking emails and blocks list/enumeration', async () => {
      const shreyaDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      const handle = 'shreya_4k8p'

      const signupBatch = writeBatch(shreyaDb)
      signupBatch.set(doc(shreyaDb, 'users', NEW_JOINER_UID), {
        uid: NEW_JOINER_UID,
        displayName: 'Shreya Kapoor',
        email: 'shreya@private.example',
        photoURL: null,
        handle,
        tripSplitId: `@${handle}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      })
      signupBatch.set(doc(shreyaDb, 'publicProfiles', handle), {
        uid: NEW_JOINER_UID,
        handle,
        tripSplitId: `@${handle}`,
        displayName: 'Shreya Kapoor',
        photoURL: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      signupBatch.set(doc(shreyaDb, 'handleClaims', handle), {
        claimed: true,
        createdAt: serverTimestamp(),
      })
      await assertSucceeds(signupBatch.commit())

      // Unauthenticated visitors can check zero-PII handleClaims/{handle} by exact ID only,
      // but CANNOT enumerate handleClaims or read publicProfiles/{handle}.
      const anonDb = testEnv.unauthenticatedContext().firestore()
      await assertSucceeds(getDoc(doc(anonDb, 'handleClaims', handle)))
      await assertFails(getDocs(collection(anonDb, 'handleClaims')))
      await assertFails(getDoc(doc(anonDb, 'publicProfiles', handle)))

      // Signed-in users can perform exact lookup on publicProfiles/{handle}
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      await assertSucceeds(getDoc(doc(adminDb, 'publicProfiles', handle)))

      // Listing/enumerating publicProfiles is strictly blocked
      await assertFails(getDocs(collection(adminDb, 'publicProfiles')))

      // Private user document remains inaccessible to other users
      await assertFails(getDoc(doc(adminDb, 'users', NEW_JOINER_UID)))

      // Another user cannot claim the same handle
      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      const hijackBatch = writeBatch(outsiderDb)
      hijackBatch.set(doc(outsiderDb, 'users', OUTSIDER_UID), {
        uid: OUTSIDER_UID,
        displayName: 'Impostor',
        email: 'impostor@example.com',
        photoURL: null,
        handle,
        tripSplitId: `@${handle}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      })
      hijackBatch.set(doc(outsiderDb, 'publicProfiles', handle), {
        uid: OUTSIDER_UID,
        handle,
        tripSplitId: `@${handle}`,
        displayName: 'Impostor',
        photoURL: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await assertFails(hijackBatch.commit())

      // Owner can update displayName, but cannot mutate handle or add email to publicProfiles
      await assertSucceeds(
        updateDoc(doc(shreyaDb, 'publicProfiles', handle), {
          displayName: 'Shreya K.',
          updatedAt: serverTimestamp(),
        }),
      )
      await assertFails(
        updateDoc(doc(shreyaDb, 'users', NEW_JOINER_UID), {
          handle: 'shreya_new',
          tripSplitId: '@shreya_new',
          updatedAt: serverTimestamp(),
        }),
      )
      await assertFails(
        updateDoc(doc(shreyaDb, 'publicProfiles', handle), {
          email: 'leak@example.com',
          updatedAt: serverTimestamp(),
        }),
      )
      await assertFails(deleteDoc(doc(shreyaDb, 'publicProfiles', handle)))
      await assertFails(deleteDoc(doc(shreyaDb, 'handleClaims', handle)))
    })

    it('enforces reserved handles, underscore rules, and forbids email fields on new public profiles and trips', async () => {
      const db = testEnv.authenticatedContext(OUTSIDER_UID).firestore()

      // Reserved handles and invalid underscore patterns rejected by rules
      for (const badHandle of ['admin', 'tripsplit', 'support', 'aarav__1', 'aarav_']) {
        const badBatch = writeBatch(db)
        badBatch.set(doc(db, 'users', OUTSIDER_UID), {
          uid: OUTSIDER_UID,
          displayName: 'Aarav',
          email: 'aarav@example.com',
          photoURL: null,
          handle: badHandle,
          tripSplitId: `@${badHandle}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        })
        badBatch.set(doc(db, 'publicProfiles', badHandle), {
          uid: OUTSIDER_UID,
          handle: badHandle,
          tripSplitId: `@${badHandle}`,
          displayName: 'Aarav',
          photoURL: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
        await assertFails(badBatch.commit())
      }

      // Email field in publicProfiles rejected
      const handle = 'aarav_92jk'
      const batch = writeBatch(db)
      batch.set(doc(db, 'users', OUTSIDER_UID), {
        uid: OUTSIDER_UID,
        displayName: 'Aarav',
        email: 'aarav@example.com',
        photoURL: null,
        handle,
        tripSplitId: `@${handle}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      })
      batch.set(doc(db, 'publicProfiles', handle), {
        uid: OUTSIDER_UID,
        handle,
        tripSplitId: `@${handle}`,
        displayName: 'Aarav',
        email: 'aarav@example.com',
        photoURL: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await assertFails(batch.commit())

      // Creating a new trip containing createdByEmail or plannedInviteEmails is rejected
      const tripId = 'trip-privacy-check'
      const code = 'PR99AB'
      const leakyTrip = writeBatch(db)
      leakyTrip.set(doc(db, 'trips', tripId), {
        name: 'Leaky Trip',
        origin: 'Delhi',
        destination: 'Shimla',
        startDate: '2026-12-10',
        endDate: '2026-12-14',
        baseCurrency: 'INR',
        description: '',
        cover: null,
        route: ['Delhi', 'Shimla'],
        createdByEmail: 'aarav@example.com',
        inviteCode: code,
        memberIds: [OUTSIDER_UID],
        createdBy: OUTSIDER_UID,
        createdByName: 'Aarav',
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        planVersion: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      leakyTrip.set(doc(db, 'trips', tripId, 'members', OUTSIDER_UID), {
        userId: OUTSIDER_UID,
        name: 'Aarav',
        tripSplitId: `@${handle}`,
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })
      leakyTrip.set(doc(db, 'inviteCodes', code), {
        tripId,
        createdBy: OUTSIDER_UID,
        createdAt: serverTimestamp(),
        status: 'active',
      })
      await assertFails(leakyTrip.commit())

      // Privacy-safe trip creation without email fields succeeds
      const cleanTrip = writeBatch(db)
      cleanTrip.set(doc(db, 'trips', tripId), {
        name: 'Clean Trip',
        origin: 'Delhi',
        destination: 'Shimla',
        startDate: '2026-12-10',
        endDate: '2026-12-14',
        baseCurrency: 'INR',
        description: '',
        cover: null,
        route: ['Delhi', 'Shimla'],
        inviteCode: code,
        memberIds: [OUTSIDER_UID],
        createdBy: OUTSIDER_UID,
        createdByName: 'Aarav',
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        planVersion: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      cleanTrip.set(doc(db, 'trips', tripId, 'members', OUTSIDER_UID), {
        userId: OUTSIDER_UID,
        name: 'Aarav',
        tripSplitId: `@${handle}`,
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })
      cleanTrip.set(doc(db, 'inviteCodes', code), {
        tripId,
        createdBy: OUTSIDER_UID,
        createdAt: serverTimestamp(),
        status: 'active',
      })
      await assertSucceeds(cleanTrip.commit())
    })
  })

  describe('In-app trip invitations', () => {
    function invitationPayload(tripId: string, recipientUid: string, senderUid = ADMIN_UID) {
      return {
        id: `${tripId}_${recipientUid}`,
        tripId,
        tripName: 'Rajasthan Roadtrip',
        tripOrigin: 'Jaipur',
        tripDestination: 'Udaipur',
        senderUid,
        senderName: 'Aman Verma',
        senderTripSplitId: '@aman_4k8p',
        recipientUid,
        recipientName: 'Meera Kapoor',
        recipientTripSplitId: '@meera_7m2q',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    }

    it('allows only the Trip Admin to send invitations for active trips and blocks self/existing/closed invites', async () => {
      const inviteId = `${TRIP_ID}_${NEW_JOINER_UID}`

      // Non-admin cannot invite
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(
        setDoc(doc(memberDb, 'tripInvitations', inviteId), invitationPayload(TRIP_ID, NEW_JOINER_UID, MEMBER_UID)),
      )

      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()

      // The transaction reads the deterministic invitation path before creating it.
      // A signed-in user may read a missing document (which contains no private data).
      const missingInvite = await assertSucceeds(
        getDoc(doc(adminDb, 'tripInvitations', inviteId)),
      )
      if (missingInvite.exists()) {
        throw new Error('The invitation path should be empty before the Admin sends an invitation.')
      }

      // Admin cannot invite self
      await assertFails(
        setDoc(doc(adminDb, 'tripInvitations', `${TRIP_ID}_${ADMIN_UID}`), invitationPayload(TRIP_ID, ADMIN_UID)),
      )

      // Admin cannot invite an existing member
      await assertFails(
        setDoc(doc(adminDb, 'tripInvitations', `${TRIP_ID}_${MEMBER_UID}`), invitationPayload(TRIP_ID, MEMBER_UID)),
      )

      // Admin cannot invite to a closed trip
      await assertFails(
        setDoc(
          doc(adminDb, 'tripInvitations', `${CLOSED_TRIP_ID}_${NEW_JOINER_UID}`),
          invitationPayload(CLOSED_TRIP_ID, NEW_JOINER_UID),
        ),
      )

      // Admin sends a valid pending invitation
      await assertSucceeds(
        setDoc(doc(adminDb, 'tripInvitations', inviteId), invitationPayload(TRIP_ID, NEW_JOINER_UID)),
      )

      // Unrelated outsider cannot read, accept, or decline the invitation
      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      await assertFails(getDoc(doc(outsiderDb, 'tripInvitations', inviteId)))
      await assertFails(
        updateDoc(doc(outsiderDb, 'tripInvitations', inviteId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        }),
      )

      // Recipient and Admin can query their pending invitations
      const recipientDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      await assertSucceeds(
        getDocs(
          query(
            collection(recipientDb, 'tripInvitations'),
            where('recipientUid', '==', NEW_JOINER_UID),
            where('status', '==', 'pending'),
          ),
        ),
      )
      await assertSucceeds(
        getDocs(
          query(
            collection(adminDb, 'tripInvitations'),
            where('tripId', '==', TRIP_ID),
            where('status', '==', 'pending'),
          ),
        ),
      )
    })

    it('supports declining, re-inviting, cancelling, and atomic privacy-safe acceptance', async () => {
      const inviteId = `${TRIP_ID}_${NEW_JOINER_UID}`
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const recipientDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()

      // 1. Admin sends invitation -> recipient declines
      await assertSucceeds(
        setDoc(doc(adminDb, 'tripInvitations', inviteId), invitationPayload(TRIP_ID, NEW_JOINER_UID)),
      )
      await assertSucceeds(
        updateDoc(doc(recipientDb, 'tripInvitations', inviteId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        }),
      )

      // 2. Admin re-invites -> Admin cancels -> recipient cannot accept cancelled invite
      await assertSucceeds(
        setDoc(doc(adminDb, 'tripInvitations', inviteId), invitationPayload(TRIP_ID, NEW_JOINER_UID)),
      )
      await assertSucceeds(
        updateDoc(doc(adminDb, 'tripInvitations', inviteId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        }),
      )
      const cancelledAccept = writeBatch(recipientDb)
      cancelledAccept.set(doc(recipientDb, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        invitationId: inviteId,
      })
      cancelledAccept.update(doc(recipientDb, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      cancelledAccept.update(doc(recipientDb, 'tripInvitations', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })
      await assertFails(cancelledAccept.commit())

      // 3. Admin re-invites -> recipient accepts atomically without email
      await assertSucceeds(
        setDoc(doc(adminDb, 'tripInvitations', inviteId), invitationPayload(TRIP_ID, NEW_JOINER_UID)),
      )

      // Reject acceptance that tries to store an email in the member document
      const leakyAccept = writeBatch(recipientDb)
      leakyAccept.set(doc(recipientDb, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        email: 'meera@private.example',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        invitationId: inviteId,
      })
      leakyAccept.update(doc(recipientDb, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      leakyAccept.update(doc(recipientDb, 'tripInvitations', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })
      await assertFails(leakyAccept.commit())

      // Valid atomic acceptance succeeds
      const okAccept = writeBatch(recipientDb)
      okAccept.set(doc(recipientDb, 'trips', TRIP_ID, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        invitationId: inviteId,
      })
      okAccept.update(doc(recipientDb, 'trips', TRIP_ID), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      okAccept.update(doc(recipientDb, 'tripInvitations', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(okAccept.commit())
    })
  })

  describe('End-to-end joined trips retrieval and membership boundaries', () => {
    it('Scenario A: joining via invite code updates parent/member docs, returns trip in memberIds query, and blocks outsiders and memberIds tampering', async () => {
      const userADb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const userBDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      const userCDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()

      const tripId = 'trip-e2e-code'
      const code = 'GOA72K'

      // 1. User A creates a trip atomically
      const createBatch = writeBatch(userADb)
      createBatch.set(doc(userADb, 'trips', tripId), {
        name: 'Goa Winter Escape',
        origin: 'Mumbai',
        destination: 'Goa',
        startDate: '2026-12-15',
        endDate: '2026-12-20',
        baseCurrency: 'INR',
        description: '',
        cover: null,
        route: ['Mumbai', 'Goa'],
        inviteCode: code,
        memberIds: [ADMIN_UID],
        createdBy: ADMIN_UID,
        createdByName: 'Aman Verma',
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        planVersion: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      createBatch.set(doc(userADb, 'trips', tripId, 'members', ADMIN_UID), {
        userId: ADMIN_UID,
        name: 'Aman Verma',
        tripSplitId: '@aman_4k8p',
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })
      createBatch.set(doc(userADb, 'inviteCodes', code), {
        tripId,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        status: 'active',
      })
      await assertSucceeds(createBatch.commit())

      // Tampering attempt: User B cannot replace ADMIN_UID in memberIds while joining
      const tamperBatch = writeBatch(userBDb)
      tamperBatch.set(doc(userBDb, 'trips', tripId, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: code,
      })
      tamperBatch.update(doc(userBDb, 'trips', tripId), {
        memberIds: [NEW_JOINER_UID, 'uid-fake-replacement'],
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertFails(tamperBatch.commit())

      // 2. User B joins atomically via the 6-character invite code
      await assertSucceeds(getDoc(doc(userBDb, 'inviteCodes', code)))
      const joinBatch = writeBatch(userBDb)
      joinBatch.set(doc(userBDb, 'trips', tripId, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        inviteCode: code,
      })
      joinBatch.update(doc(userBDb, 'trips', tripId), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(joinBatch.commit())

      // 3. Verify member doc, parent memberIds, and memberCount
      const memberSnap = await assertSucceeds(getDoc(doc(userBDb, 'trips', tripId, 'members', NEW_JOINER_UID)))
      if (!memberSnap.exists() || memberSnap.data().status !== 'joined' || memberSnap.data().role !== 'member') {
        throw new Error('Joined member document was not created with expected role/status.')
      }

      const tripSnap = await assertSucceeds(getDoc(doc(userBDb, 'trips', tripId)))
      const tripData = tripSnap.data()
      if (!tripData || !Array.isArray(tripData.memberIds) || !tripData.memberIds.includes(NEW_JOINER_UID) || tripData.memberCount !== 2) {
        throw new Error('Parent trip memberIds or memberCount did not update consistently after invite-code join.')
      }

      // 4. Exact joined-trip query returns the newly joined trip for User B
      const joinedQuerySnap = await assertSucceeds(
        getDocs(query(collection(userBDb, 'trips'), where('memberIds', 'array-contains', NEW_JOINER_UID))),
      )
      if (!joinedQuerySnap.docs.some((item) => item.id === tripId)) {
        throw new Error('Joined-trip query did not return the trip joined via invite code.')
      }
      await assertSucceeds(getDocs(collection(userBDb, 'trips', tripId, 'members')))

      // 5. Unrelated User C cannot open or enumerate the trip
      await assertFails(getDoc(doc(userCDb, 'trips', tripId)))
      await assertFails(getDocs(collection(userCDb, 'trips', tripId, 'members')))
      await assertFails(getDocs(collection(userCDb, 'trips')))
      const outsiderSnap = await assertSucceeds(
        getDocs(query(collection(userCDb, 'trips'), where('memberIds', 'array-contains', OUTSIDER_UID))),
      )
      if (outsiderSnap.docs.some((item) => item.id === tripId)) {
        throw new Error('Outsider query unexpectedly returned private trip.')
      }
    })

    it('Scenario B: accepting an in-app invitation updates parent/member docs and returns the trip in memberIds query', async () => {
      const userADb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const userBDb = testEnv.authenticatedContext(NEW_JOINER_UID).firestore()
      const tripId = 'trip-e2e-invite'
      const inviteId = `${tripId}_${NEW_JOINER_UID}`
      const code = 'INV84M'

      const createBatch = writeBatch(userADb)
      createBatch.set(doc(userADb, 'trips', tripId), {
        name: 'Kerala Backwaters',
        origin: 'Kochi',
        destination: 'Alleppey',
        startDate: '2026-12-18',
        endDate: '2026-12-22',
        baseCurrency: 'INR',
        description: '',
        cover: null,
        route: ['Kochi', 'Alleppey'],
        inviteCode: code,
        memberIds: [ADMIN_UID],
        createdBy: ADMIN_UID,
        createdByName: 'Aman Verma',
        status: 'active',
        itineraryStatus: 'draft',
        memberCount: 1,
        planVersion: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      createBatch.set(doc(userADb, 'trips', tripId, 'members', ADMIN_UID), {
        userId: ADMIN_UID,
        name: 'Aman Verma',
        tripSplitId: '@aman_4k8p',
        role: 'admin',
        status: 'joined',
        joinedAt: serverTimestamp(),
      })
      createBatch.set(doc(userADb, 'inviteCodes', code), {
        tripId,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        status: 'active',
      })
      await assertSucceeds(createBatch.commit())

      // Admin sends in-app invitation to User B
      await assertSucceeds(
        setDoc(doc(userADb, 'tripInvitations', inviteId), {
          id: inviteId,
          tripId,
          tripName: 'Kerala Backwaters',
          tripOrigin: 'Kochi',
          tripDestination: 'Alleppey',
          senderUid: ADMIN_UID,
          senderName: 'Aman Verma',
          senderTripSplitId: '@aman_4k8p',
          recipientUid: NEW_JOINER_UID,
          recipientName: 'Meera Kapoor',
          recipientTripSplitId: '@meera_7m2q',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      )

      // Before acceptance, pending invitee CANNOT read the private trip
      await assertFails(getDoc(doc(userBDb, 'trips', tripId)))
      const preAcceptSnap = await assertSucceeds(
        getDocs(query(collection(userBDb, 'trips'), where('memberIds', 'array-contains', NEW_JOINER_UID))),
      )
      if (preAcceptSnap.docs.some((item) => item.id === tripId)) {
        throw new Error('Pending invitee saw private trip before accepting invitation.')
      }

      // User B accepts invitation atomically
      const acceptBatch = writeBatch(userBDb)
      acceptBatch.set(doc(userBDb, 'trips', tripId, 'members', NEW_JOINER_UID), {
        userId: NEW_JOINER_UID,
        name: 'Meera Kapoor',
        tripSplitId: '@meera_7m2q',
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        invitationId: inviteId,
      })
      acceptBatch.update(doc(userBDb, 'trips', tripId), {
        memberIds: arrayUnion(NEW_JOINER_UID),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })
      acceptBatch.update(doc(userBDb, 'tripInvitations', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })
      await assertSucceeds(acceptBatch.commit())

      // Verify exact joined-trip query and workspace read access
      const postAcceptSnap = await assertSucceeds(
        getDocs(query(collection(userBDb, 'trips'), where('memberIds', 'array-contains', NEW_JOINER_UID))),
      )
      if (!postAcceptSnap.docs.some((item) => item.id === tripId)) {
        throw new Error('Joined-trip query did not return the trip after accepting in-app invitation.')
      }
      const tripSnap = await assertSucceeds(getDoc(doc(userBDb, 'trips', tripId)))
      if (tripSnap.data()?.memberCount !== 2 || !tripSnap.data()?.memberIds?.includes(NEW_JOINER_UID)) {
        throw new Error('Parent trip membership metadata was inconsistent after in-app invite acceptance.')
      }
      await assertSucceeds(getDocs(collection(userBDb, 'trips', tripId, 'members')))
    })

    it('Scenario C: enforces query isolation for outsiders, pending invitees, and former members', async () => {
      // Former member can still list and read their historical trip
      const formerDb = testEnv.authenticatedContext(FORMER_UID).firestore()
      const formerTrips = await assertSucceeds(
        getDocs(query(collection(formerDb, 'trips'), where('memberIds', 'array-contains', FORMER_UID))),
      )
      if (!formerTrips.docs.some((item) => item.id === TRIP_ID)) {
        throw new Error('Former member lost historical list access to their trip.')
      }

      // Pending invitee cannot read private trip or find it via memberIds query
      const pendingDb = testEnv.authenticatedContext(PENDING_UID).firestore()
      await assertFails(getDoc(doc(pendingDb, 'trips', TRIP_ID)))
      const pendingTrips = await assertSucceeds(
        getDocs(query(collection(pendingDb, 'trips'), where('memberIds', 'array-contains', PENDING_UID))),
      )
      if (pendingTrips.docs.length !== 0) {
        throw new Error('Pending invitee unexpectedly saw a trip before joining.')
      }

      // Outsider cannot query all trips or spoof another member's UID in query filters
      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      await assertFails(getDocs(collection(outsiderDb, 'trips')))
      await assertFails(
        getDocs(query(collection(outsiderDb, 'trips'), where('createdBy', '==', ADMIN_UID))),
      )
      await assertFails(
        getDocs(query(collection(outsiderDb, 'trips'), where('memberIds', 'array-contains', MEMBER_UID))),
      )
      // Outsider cannot add themselves directly to memberIds without a valid invite
      await assertFails(
        updateDoc(doc(outsiderDb, 'trips', TRIP_ID), {
          memberIds: arrayUnion(OUTSIDER_UID),
          memberCount: increment(1),
          updatedAt: serverTimestamp(),
        }),
      )
    })

    it('Scenario D: legacy trips missing memberIds remain private, readable by creator, and queryable once repaired', async () => {
      const legacyTripId = 'trip-legacy-no-member-ids'
      const createdAt = Timestamp.fromDate(new Date('2025-10-01T08:00:00.000Z'))

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        await setDoc(doc(db, 'trips', legacyTripId), {
          name: 'Legacy Ladakh Trip',
          origin: 'Delhi',
          destination: 'Leh',
          startDate: '2025-10-01',
          endDate: '2025-10-08',
          baseCurrency: 'INR',
          route: ['Delhi', 'Leh'],
          createdBy: ADMIN_UID,
          createdByName: 'Aman Verma',
          status: 'active',
          itineraryStatus: 'draft',
          memberCount: 2,
          createdAt,
          updatedAt: createdAt,
        })
        await setDoc(doc(db, 'trips', legacyTripId, 'members', ADMIN_UID), {
          userId: ADMIN_UID,
          name: 'Aman Verma',
          role: 'admin',
          status: 'joined',
          joinedAt: createdAt,
        })
        await setDoc(doc(db, 'trips', legacyTripId, 'members', MEMBER_UID), {
          userId: MEMBER_UID,
          name: 'Riya Sen',
          role: 'member',
          status: 'joined',
          joinedAt: createdAt,
        })
      })

      // Creator still retrieves legacy trip via createdBy query; outsider cannot read it
      const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore()
      const ownerSnap = await assertSucceeds(
        getDocs(query(collection(adminDb, 'trips'), where('createdBy', '==', ADMIN_UID))),
      )
      if (!ownerSnap.docs.some((item) => item.id === legacyTripId)) {
        throw new Error('Creator could not query legacy trip missing memberIds.')
      }

      const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore()
      await assertFails(getDoc(doc(outsiderDb, 'trips', legacyTripId)))

      // Regular member cannot directly rewrite memberIds on a legacy trip
      const memberDb = testEnv.authenticatedContext(MEMBER_UID).firestore()
      await assertFails(
        updateDoc(doc(memberDb, 'trips', legacyTripId), {
          memberIds: [ADMIN_UID, MEMBER_UID],
          memberCount: 2,
          updatedAt: serverTimestamp(),
        }),
      )

      // After Admin-authorized migration repairs memberIds, joined-trip query succeeds for MEMBER_UID
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await updateDoc(doc(context.firestore(), 'trips', legacyTripId), {
          memberIds: [ADMIN_UID, MEMBER_UID],
          memberCount: 2,
          updatedAt: serverTimestamp(),
        })
      })

      const repairedSnap = await assertSucceeds(
        getDocs(query(collection(memberDb, 'trips'), where('memberIds', 'array-contains', MEMBER_UID))),
      )
      if (!repairedSnap.docs.some((item) => item.id === legacyTripId)) {
        throw new Error('Joined member could not query legacy trip after Admin membership repair.')
      }
    })
  })
})
