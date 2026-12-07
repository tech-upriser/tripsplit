import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'

import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'
import { getEligibleExpenseMemberIds } from '@/lib/trips/membership'
import { validateExpense } from '@/lib/trips/balances'
import { buildSettlementPlan, isSameTransfer, recordSuggestedSettlement } from '@/lib/trips/settlements'
import type { TripExpense } from '@/lib/types/expense'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'

function asIso(value: unknown, fallback = ''): string {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toISOString()
  }
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return value
  return fallback
}

function mapExpense(id: string, data: Record<string, unknown>): TripExpense {
  const date = typeof data.date === 'string' ? data.date : ''
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Untitled expense',
    amountMinor: typeof data.amountMinor === 'number' ? data.amountMinor : 0,
    currency: typeof data.currency === 'string' ? data.currency : 'INR',
    category: data.category as TripExpense['category'],
    paidByMemberId: typeof data.paidByMemberId === 'string' ? data.paidByMemberId : '',
    date,
    incurredAt: asIso(data.incurredAt, date ? `${date}T12:00:00.000Z` : ''),
    splitType: data.splitType === 'exact' ? 'exact' : 'equal',
    splits: Array.isArray(data.splits) ? data.splits as TripExpense['splits'] : [],
    includedMemberIdsOverride: Array.isArray(data.includedMemberIdsOverride)
      ? data.includedMemberIdsOverride.filter((id): id is string => typeof id === 'string')
      : [],
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    createdAt: asIso(data.createdAt),
    updatedAt: asIso(data.updatedAt),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  }
}

function mapSettlement(id: string, data: Record<string, unknown>): TripSettlement {
  return {
    id,
    fromMemberId: typeof data.fromMemberId === 'string' ? data.fromMemberId : '',
    toMemberId: typeof data.toMemberId === 'string' ? data.toMemberId : '',
    amountMinor: typeof data.amountMinor === 'number' ? data.amountMinor : 0,
    currency: typeof data.currency === 'string' ? data.currency : 'INR',
    date: typeof data.date === 'string' ? data.date : '',
    status: data.status === 'voided' ? 'voided' : 'recorded',
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    createdAt: asIso(data.createdAt),
    updatedAt: asIso(data.updatedAt),
    voidedAt: asIso(data.voidedAt) || undefined,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  }
}

export function subscribeToTripExpenses(
  tripId: string,
  onNext: (expenses: TripExpense[]) => void,
  onError: (error: Error) => void,
) {
  const db = getFirestoreDb()
  if (!db) throw new Error('Cloud Firestore is not configured.')
  return onSnapshot(
    query(collection(db, 'trips', tripId, 'expenses'), orderBy('createdAt', 'desc')),
    (snapshot) => onNext(snapshot.docs.map((item) => mapExpense(item.id, item.data()))),
    onError,
  )
}

export function subscribeToTripSettlements(
  tripId: string,
  onNext: (settlements: TripSettlement[]) => void,
  onError: (error: FirestoreError) => void,
) {
  const db = getFirestoreDb()
  if (!db) throw new Error('Cloud Firestore is not configured.')
  return onSnapshot(
    query(collection(db, 'trips', tripId, 'settlements'), orderBy('createdAt', 'desc')),
    (snapshot) => onNext(snapshot.docs.map((item) => mapSettlement(item.id, item.data()))),
    onError,
  )
}

export async function saveTripExpense(tripId: string, expense: TripExpense): Promise<void> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) throw new Error('Sign in before saving a shared expense.')

  const tripRef = doc(db, 'trips', tripId)
  const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
  const membersQuery = query(collection(db, 'trips', tripId, 'members'))
  const expenseRef = doc(db, 'trips', tripId, 'expenses', expense.id)

  await runTransaction(db, async (transaction) => {
    const [tripSnapshot, currentMemberSnapshot, membersSnapshot, existingExpenseSnapshot] = await Promise.all([
      transaction.get(tripRef),
      transaction.get(memberRef),
      transaction.get(membersQuery),
      transaction.get(expenseRef),
    ])
    if (!tripSnapshot.exists()) throw new Error('This trip could not be found.')
    if (!currentMemberSnapshot.exists() || currentMemberSnapshot.data().status !== 'joined') {
      throw new Error('Only active trip members can add or edit expenses.')
    }
    const trip = tripSnapshot.data()
    if (trip.status !== 'active') throw new Error('This trip is closed. Expenses are read-only.')

    const currentMember = currentMemberSnapshot.data()
    const isAdmin = currentMember.role === 'admin'
    const memberships = membersSnapshot.docs.map((memberDoc) => {
      const data = memberDoc.data()
      return {
        id: memberDoc.id,
        status: data.status === 'left' ? 'left' as const : data.status === 'pending-invite' ? 'pending-invite' as const : 'joined' as const,
        joinedAt: asIso(data.joinedAt),
        leftAt: asIso(data.leftAt) || undefined,
      }
    })
    const memberIds = new Set(memberships.map((item) => item.id))
    const validation = validateExpense(expense, memberIds, String(trip.baseCurrency ?? 'INR'))
    if (validation.length > 0) throw new Error(validation[0]?.message ?? 'This expense is not valid.')

    const incurredAt = expense.incurredAt ? new Date(expense.incurredAt) : new Date(`${expense.date}T12:00:00.000Z`)
    if (!Number.isFinite(incurredAt.getTime())) throw new Error('Choose a valid date and time for this expense.')

    const overrides = [...new Set(expense.includedMemberIdsOverride ?? [])]
    const existingData = existingExpenseSnapshot.exists() ? existingExpenseSnapshot.data() : null
    const priorOverrides = Array.isArray(existingData?.includedMemberIdsOverride)
      ? existingData.includedMemberIdsOverride.filter((id): id is string => typeof id === 'string')
      : []
    const preservesPriorAdminOverride =
      existingData !== null &&
      overrides.length === priorOverrides.length &&
      overrides.every((id) => priorOverrides.includes(id))
    if (!isAdmin && (overrides.length > 0 || priorOverrides.length > 0) && !preservesPriorAdminOverride) {
      throw new Error('Only the Trip Admin can add or change a fixed-expense override.')
    }
    const splitMemberIds = expense.splits.map((split) => split.memberId)
    if (overrides.some((id) => !splitMemberIds.includes(id))) {
      throw new Error('An Admin override must belong to someone selected for this expense.')
    }
    const eligibleIds = new Set(getEligibleExpenseMemberIds(memberships, incurredAt.toISOString(), overrides))
    if (splitMemberIds.some((id) => !eligibleIds.has(id))) {
      throw new Error('One or more selected travellers were not part of the trip when this expense occurred. Ask the Trip Admin to approve a fixed-expense override.')
    }

    let createdBy = user.uid
    let createdAt: unknown = serverTimestamp()
    if (existingExpenseSnapshot.exists()) {
      const existing = existingExpenseSnapshot.data()
      if (existing.createdBy !== user.uid && !isAdmin) {
        throw new Error('Only the person who added this expense or the Trip Admin can edit it.')
      }
      createdBy = typeof existing.createdBy === 'string' ? existing.createdBy : user.uid
      createdAt = existing.createdAt
    }

    transaction.set(expenseRef, {
      id: expense.id,
      title: expense.title.trim(),
      amountMinor: expense.amountMinor,
      currency: expense.currency,
      category: expense.category,
      paidByMemberId: expense.paidByMemberId,
      date: expense.date,
      incurredAt: Timestamp.fromDate(incurredAt),
      splitType: expense.splitType,
      splits: expense.splits,
      participantIds: splitMemberIds,
      includedMemberIdsOverride: overrides,
      notes: expense.notes?.trim() || '',
      createdBy,
      createdAt,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    })
  })
}

export async function deleteTripExpense(tripId: string, expenseId: string): Promise<void> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) throw new Error('Sign in before deleting an expense.')

  const tripRef = doc(db, 'trips', tripId)
  const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
  const expenseRef = doc(db, 'trips', tripId, 'expenses', expenseId)
  await runTransaction(db, async (transaction) => {
    const [tripSnapshot, memberSnapshot, expenseSnapshot] = await Promise.all([
      transaction.get(tripRef),
      transaction.get(memberRef),
      transaction.get(expenseRef),
    ])
    if (!tripSnapshot.exists() || !expenseSnapshot.exists()) throw new Error('This expense could not be found.')
    if (!memberSnapshot.exists() || memberSnapshot.data().status !== 'joined') {
      throw new Error('Only active trip members can delete expenses.')
    }
    const member = memberSnapshot.data()
    if (expenseSnapshot.data().createdBy !== user.uid && member.role !== 'admin') {
      throw new Error('Only the person who added this expense or the Trip Admin can delete it.')
    }
    if (tripSnapshot.data().status !== 'active') throw new Error('This trip is closed. Expenses are read-only.')
    transaction.delete(expenseRef)
  })
}

export async function recordTripSettlement(tripId: string, suggestion: SuggestedTransfer): Promise<void> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) throw new Error('Sign in before recording a payment.')

  const tripRef = doc(db, 'trips', tripId)
  const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
  const membersQuery = query(collection(db, 'trips', tripId, 'members'))
  const expensesQuery = query(collection(db, 'trips', tripId, 'expenses'))
  const settlementsQuery = query(collection(db, 'trips', tripId, 'settlements'))
  const settlementRef = doc(collection(db, 'trips', tripId, 'settlements'))
  const now = new Date()
  const nowIso = now.toISOString()

  await runTransaction(db, async (transaction) => {
    const [tripSnapshot, memberSnapshot, membersSnapshot, expenseSnapshot, settlementSnapshot] = await Promise.all([
      transaction.get(tripRef),
      transaction.get(memberRef),
      transaction.get(membersQuery),
      transaction.get(expensesQuery),
      transaction.get(settlementsQuery),
    ])
    if (!tripSnapshot.exists() || !memberSnapshot.exists() || memberSnapshot.data().status !== 'joined') {
      throw new Error('Only active trip members can record payments.')
    }
    if (tripSnapshot.data().status !== 'active') throw new Error('This trip is closed and payments are locked.')

    const ledger = {
      currency: String(tripSnapshot.data().baseCurrency ?? 'INR'),
      members: membersSnapshot.docs.map((item) => ({ id: item.id })),
      expenses: expenseSnapshot.docs.map((item) => mapExpense(item.id, item.data())),
      settlements: settlementSnapshot.docs.map((item) => mapSettlement(item.id, item.data())),
    }
    const currentPlan = buildSettlementPlan(ledger)
    if (!currentPlan.some((item) => isSameTransfer(item, suggestion))) {
      throw new Error('The payment plan changed. Refresh the balances and review the latest suggestion.')
    }
    const result = recordSuggestedSettlement(ledger, suggestion, {
      id: settlementRef.id,
      now: nowIso,
      date: nowIso.slice(0, 10),
    })
    if (!result.ok) throw new Error(result.message)

    const settlementDocument: Record<string, unknown> = {
      id: result.settlement.id,
      fromMemberId: result.settlement.fromMemberId,
      toMemberId: result.settlement.toMemberId,
      amountMinor: result.settlement.amountMinor,
      currency: result.settlement.currency,
      date: result.settlement.date,
      status: result.settlement.status,
      createdBy: user.uid,
      updatedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
    if (result.settlement.notes) settlementDocument.notes = result.settlement.notes

    transaction.set(settlementRef, settlementDocument)
  })
}

export async function voidTripSettlement(tripId: string, settlementId: string): Promise<void> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) throw new Error('Sign in before undoing a payment.')

  const tripRef = doc(db, 'trips', tripId)
  const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
  const settlementRef = doc(db, 'trips', tripId, 'settlements', settlementId)
  await runTransaction(db, async (transaction) => {
    const [tripSnapshot, memberSnapshot, settlementSnapshot] = await Promise.all([
      transaction.get(tripRef),
      transaction.get(memberRef),
      transaction.get(settlementRef),
    ])
    if (!tripSnapshot.exists() || !settlementSnapshot.exists()) throw new Error('This payment could not be found.')
    if (!memberSnapshot.exists() || memberSnapshot.data().status !== 'joined') {
      throw new Error('Only active trip members can undo a payment.')
    }
    const member = memberSnapshot.data()
    const settlement = settlementSnapshot.data()
    if (settlement.status === 'voided') throw new Error('This payment has already been undone.')
    if (settlement.createdBy !== user.uid && member.role !== 'admin') {
      throw new Error('Only the person who recorded this payment or the Trip Admin can undo it.')
    }
    if (tripSnapshot.data().status !== 'active') throw new Error('This trip is closed and payments are locked.')
    transaction.update(settlementRef, {
      status: 'voided',
      voidedAt: serverTimestamp(),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    })
  })
}
