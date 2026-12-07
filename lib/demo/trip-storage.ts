import type { DashboardUser } from '@/lib/types/dashboard'
import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'
import type { CreateTripInput, TripWorkspaceMember } from '@/lib/types/trip'

const STORAGE_KEY = 'tripsplit:demo-trips:v1'

export interface StoredDemoTrip {
  id: string
  createdAt: string
  updatedAt?: string
  createdBy: Pick<DashboardUser, 'id' | 'displayName' | 'email'>
  trip: CreateTripInput
  members: TripWorkspaceMember[]
  expenses: TripExpense[]
  settlements: TripSettlement[]
  status: 'active' | 'closed'
  closedAt?: string
}

function nameFromEmail(email: string) {
  const localPart = email.split('@')[0] ?? email
  const words = localPart.replace(/[._-]+/g, ' ').trim()
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase()) || email
}

function isWorkspaceMember(value: unknown): value is TripWorkspaceMember {
  if (!value || typeof value !== 'object') return false
  const member = value as Partial<TripWorkspaceMember>
  return (
    typeof member.id === 'string' &&
    typeof member.name === 'string' &&
    typeof member.email === 'string' &&
    (member.role === 'admin' || member.role === 'member') &&
    (member.status === 'joined' || member.status === 'pending-invite')
  )
}

function isTripExpense(value: unknown): value is TripExpense {
  if (!value || typeof value !== 'object') return false
  const expense = value as Partial<TripExpense>
  return (
    typeof expense.id === 'string' &&
    typeof expense.title === 'string' &&
    typeof expense.amountMinor === 'number' &&
    Number.isSafeInteger(expense.amountMinor) &&
    typeof expense.currency === 'string' &&
    typeof expense.paidByMemberId === 'string' &&
    Array.isArray(expense.splits)
  )
}

function isTripSettlement(value: unknown): value is TripSettlement {
  if (!value || typeof value !== 'object') return false
  const settlement = value as Partial<TripSettlement>
  return (
    typeof settlement.id === 'string' &&
    typeof settlement.fromMemberId === 'string' &&
    typeof settlement.toMemberId === 'string' &&
    settlement.fromMemberId !== settlement.toMemberId &&
    typeof settlement.amountMinor === 'number' &&
    Number.isSafeInteger(settlement.amountMinor) &&
    settlement.amountMinor > 0 &&
    typeof settlement.currency === 'string' &&
    typeof settlement.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(settlement.date) &&
    typeof settlement.createdAt === 'string' &&
    settlement.createdAt.length > 0 &&
    (settlement.status === 'recorded' || settlement.status === 'voided') &&
    (settlement.voidedAt === undefined || typeof settlement.voidedAt === 'string')
  )
}

/** Convert older v1 records to the current shape without discarding their trip. */
function normalizeStoredDemoTrip(value: unknown): StoredDemoTrip | undefined {
  if (!value || typeof value !== 'object') return undefined

  const candidate = value as Partial<StoredDemoTrip>
  const creator = candidate.createdBy
  const trip = candidate.trip
  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.createdAt !== 'string' ||
    !creator ||
    typeof creator.id !== 'string' ||
    typeof creator.displayName !== 'string' ||
    typeof creator.email !== 'string' ||
    !trip ||
    typeof trip.name !== 'string' ||
    !Array.isArray(trip.stops)
  ) {
    return undefined
  }

  const inviteEmails = Array.isArray(trip.inviteEmails) ? trip.inviteEmails : []
  const storedMembers = Array.isArray(candidate.members)
    ? candidate.members.filter(isWorkspaceMember)
    : []
  const members =
    storedMembers.length > 0
      ? storedMembers
      : [
          {
            id: creator.id,
            name: creator.displayName,
            email: creator.email,
            role: 'admin' as const,
            status: 'joined' as const,
            joinedAt: candidate.createdAt,
          },
          ...inviteEmails
            .filter((email): email is string => typeof email === 'string')
            .map((email, index) => ({
              id: `invite-${index}-${email.toLowerCase()}`,
              name: nameFromEmail(email),
              email,
              role: 'member' as const,
              status: 'pending-invite' as const,
            })),
        ]

  return {
    id: candidate.id,
    createdAt: candidate.createdAt,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : candidate.createdAt,
    createdBy: {
      id: creator.id,
      displayName: creator.displayName,
      email: creator.email,
    },
    trip: {
      ...trip,
      inviteEmails: inviteEmails.filter((email): email is string => typeof email === 'string'),
    } as CreateTripInput,
    members,
    expenses: Array.isArray(candidate.expenses) ? candidate.expenses.filter(isTripExpense) : [],
    settlements: Array.isArray(candidate.settlements) ? candidate.settlements.filter(isTripSettlement) : [],
    status: candidate.status === 'closed' ? 'closed' : 'active',
    closedAt: typeof candidate.closedAt === 'string' ? candidate.closedAt : undefined,
  }
}

function writeStoredDemoTrips(records: StoredDemoTrip[]) {
  if (typeof window === 'undefined') {
    throw new Error('Demo trips can only be saved in a browser.')
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
  } catch {
    throw new Error(
      'This browser could not save the demo trip. Check available site storage and try again.',
    )
  }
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
    return Array.isArray(parsed)
      ? parsed.map(normalizeStoredDemoTrip).filter((record): record is StoredDemoTrip => Boolean(record))
      : []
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

  const now = new Date().toISOString()
  const id = `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const record: StoredDemoTrip = {
    id,
    createdAt: now,
    updatedAt: now,
    createdBy: {
      id: creator.id,
      displayName: creator.displayName,
      email: creator.email,
    },
    trip,
    members: [
      {
        id: creator.id,
        name: creator.displayName,
        email: creator.email,
        role: 'admin',
        status: 'joined',
        joinedAt: now,
      },
      ...trip.inviteEmails.map((email, index) => ({
        id: `invite-${index}-${email.toLowerCase()}`,
        name: nameFromEmail(email),
        email,
        role: 'member' as const,
        status: 'pending-invite' as const,
      })),
    ],
    expenses: [],
    settlements: [],
    status: 'active',
  }

  writeStoredDemoTrips([record, ...listStoredDemoTrips()])
  return record
}

export function getStoredDemoTrip(tripId: string): StoredDemoTrip | undefined {
  return listStoredDemoTrips().find((record) => record.id === tripId)
}

export function updateStoredDemoTrip(
  tripId: string,
  updater: (current: StoredDemoTrip) => StoredDemoTrip,
): StoredDemoTrip {
  const records = listStoredDemoTrips()
  const current = records.find((record) => record.id === tripId)
  if (!current) throw new Error('This trip is no longer available in this browser.')

  const updated = {
    ...updater(current),
    updatedAt: new Date().toISOString(),
  }
  writeStoredDemoTrips(records.map((record) => (record.id === tripId ? updated : record)))
  return updated
}
