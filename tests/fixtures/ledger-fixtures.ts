import type { LedgerInput } from '@/lib/trips/balances'
import { splitAmountEqually } from '@/lib/trips/expenses'
import type { NetBalance } from '@/lib/trips/settlements'
import type { TripExpense, TripExpenseSplit } from '@/lib/types/expense'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'
import type { ExpenseCategory, SplitType } from '@/lib/types/trip'

export interface TestMember {
  id: string
  name: string
}

export const DEFAULT_TIMESTAMP = '2026-04-10T10:00:00.000Z'
export const DEFAULT_DATE = '2026-04-10'

export const STANDARD_MEMBERS: readonly TestMember[] = [
  { id: 'aman', name: 'Aman' },
  { id: 'riya', name: 'Riya' },
  { id: 'karan', name: 'Karan' },
  { id: 'neha', name: 'Neha' },
] as const

export function makeMembers(ids: readonly string[]): TestMember[] {
  return ids.map((id) => ({ id, name: id.toUpperCase() }))
}

export interface MakeExpenseOptions {
  id?: string
  title?: string
  amountMinor?: number
  currency?: string
  category?: ExpenseCategory
  paidByMemberId?: string
  date?: string
  splitType?: SplitType
  splits?: TripExpenseSplit[]
  participantIds?: string[]
  notes?: string
  createdAt?: string
  updatedAt?: string
}

export function makeExpense(options: MakeExpenseOptions = {}): TripExpense {
  const amountMinor = options.amountMinor ?? 10_000
  const participantIds = options.participantIds ?? ['aman', 'riya']
  const splits = options.splits ?? splitAmountEqually(amountMinor, participantIds)

  return {
    id: options.id ?? 'exp-1',
    title: options.title ?? 'Dinner at Jaipur',
    amountMinor,
    currency: options.currency ?? 'INR',
    category: options.category ?? 'food',
    paidByMemberId: options.paidByMemberId ?? 'aman',
    date: options.date ?? DEFAULT_DATE,
    splitType: options.splitType ?? 'equal',
    splits,
    notes: options.notes,
    createdAt: options.createdAt ?? DEFAULT_TIMESTAMP,
    updatedAt: options.updatedAt ?? DEFAULT_TIMESTAMP,
  }
}

export interface MakeSettlementOptions {
  id?: string
  fromMemberId?: string
  toMemberId?: string
  amountMinor?: number
  currency?: string
  date?: string
  status?: 'recorded' | 'voided'
  notes?: string
  createdAt?: string
  updatedAt?: string
  voidedAt?: string
}

export function makeSettlement(options: MakeSettlementOptions = {}): TripSettlement {
  return {
    id: options.id ?? 'set-1',
    fromMemberId: options.fromMemberId ?? 'riya',
    toMemberId: options.toMemberId ?? 'aman',
    amountMinor: options.amountMinor ?? 5_000,
    currency: options.currency ?? 'INR',
    date: options.date ?? DEFAULT_DATE,
    status: options.status ?? 'recorded',
    notes: options.notes,
    createdAt: options.createdAt ?? DEFAULT_TIMESTAMP,
    updatedAt: options.updatedAt ?? DEFAULT_TIMESTAMP,
    voidedAt: options.voidedAt,
  }
}

export function makeLedger(overrides: Partial<LedgerInput> = {}): LedgerInput {
  return {
    currency: overrides.currency ?? 'INR',
    members: overrides.members ?? STANDARD_MEMBERS,
    expenses: overrides.expenses ?? [],
    settlements: overrides.settlements ?? [],
  }
}

/**
 * Deterministic Mulberry32 PRNG for repeatable property-based tests.
 * Never uses Math.random() so every test run is strictly reproducible.
 */
export function createPrng(seed: number) {
  let state = seed >>> 0
  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  return {
    nextFloat,
    nextInt(min: number, maxInclusive: number): number {
      return min + Math.floor(nextFloat() * (maxInclusive - min + 1))
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(nextFloat() * items.length)]!
    },
    sampleSubset<T>(items: readonly T[], minSize = 1): T[] {
      const shuffled = [...items]
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(nextFloat() * (i + 1))
        const tmp = shuffled[i]!
        shuffled[i] = shuffled[j]!
        shuffled[j] = tmp
      }
      const size = Math.min(shuffled.length, Math.max(minSize, this.nextInt(minSize, shuffled.length)))
      return shuffled.slice(0, size)
    },
  }
}

/**
 * Applies a settlement plan to a copy of member net balances and returns the
 * resulting post-settlement net balance map. A valid complete settlement plan
 * must reduce every member's balance to exact 0.
 */
export function applyTransfersToBalances(
  balances: readonly NetBalance[],
  transfers: readonly SuggestedTransfer[],
): Map<string, number> {
  const remaining = new Map<string, number>()
  for (const entry of balances) {
    remaining.set(entry.memberId, entry.netMinor)
  }
  for (const transfer of transfers) {
    remaining.set(transfer.fromMemberId, (remaining.get(transfer.fromMemberId) ?? 0) + transfer.amountMinor)
    remaining.set(transfer.toMemberId, (remaining.get(transfer.toMemberId) ?? 0) - transfer.amountMinor)
  }
  return remaining
}
