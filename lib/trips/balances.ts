import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'

/**
 * Pure balance engine. Every amount is an integer in the currency's smallest
 * unit, so balances are exact and always reconcile to zero.
 *
 *   net = paid − assigned shares + settlements sent − settlements received
 *
 * Positive net: the member should receive money. Negative net: the member owes.
 */

export interface LedgerInput {
  currency: string
  members: readonly { id: string }[]
  expenses: readonly TripExpense[]
  settlements: readonly TripSettlement[]
}

export type ExpenseIssueCode =
  | 'invalid-amount'
  | 'currency-mismatch'
  | 'missing-payer'
  | 'no-participants'
  | 'missing-participant'
  | 'duplicate-participant'
  | 'invalid-share'
  | 'split-mismatch'

export interface ExpenseIssue {
  expenseId: string
  title: string
  code: ExpenseIssueCode
  message: string
}

export type SettlementIssueCode =
  | 'invalid-amount'
  | 'currency-mismatch'
  | 'missing-member'
  | 'self-transfer'

export interface SettlementIssue {
  settlementId: string
  code: SettlementIssueCode
  message: string
}

export interface MemberBalance {
  memberId: string
  /** Sum of expenses this member paid for. */
  paidMinor: number
  /** Sum of the expense shares assigned to this member. */
  shareMinor: number
  /** Recorded settlements this member paid to others. */
  settlementsSentMinor: number
  /** Recorded settlements this member received from others. */
  settlementsReceivedMinor: number
  /** paid − share, before any settlement is applied. */
  netBeforeSettlementsMinor: number
  /** Outstanding balance after recorded settlements. */
  netMinor: number
}

export interface TripBalanceSummary {
  currency: string
  balances: MemberBalance[]
  /** Spending from valid expenses only — the figure the balances are based on. */
  totalSpentMinor: number
  includedExpenseCount: number
  expenseIssues: ExpenseIssue[]
  settlementIssues: SettlementIssue[]
  /** Total of recorded (non-voided) settlements applied to balances. */
  totalSettledMinor: number
  /** True when every net balance sums to exactly zero. */
  reconciled: boolean
}

export function isPositiveMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function isNonNegativeMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function safeAdd(a: number, b: number) {
  const total = a + b
  if (!Number.isSafeInteger(total)) throw new RangeError('Amount is too large to calculate safely.')
  return total
}

/** All problems that prevent an expense from being applied to balances. Empty = valid. */
export function validateExpense(
  expense: TripExpense,
  memberIds: ReadonlySet<string>,
  currency: string,
): ExpenseIssue[] {
  const issues: ExpenseIssue[] = []
  const add = (code: ExpenseIssueCode, message: string) =>
    issues.push({ expenseId: expense.id, title: expense.title, code, message })

  if (!isPositiveMinorAmount(expense.amountMinor)) {
    add('invalid-amount', 'The amount must be a whole number of minor units greater than zero.')
  }
  if (expense.currency !== currency) {
    add('currency-mismatch', `Recorded in ${expense.currency}, but the trip uses ${currency}.`)
  }
  if (!memberIds.has(expense.paidByMemberId)) {
    add('missing-payer', 'The person who paid is no longer part of this trip.')
  }

  const splits = Array.isArray(expense.splits) ? expense.splits : []
  if (splits.length === 0) {
    add('no-participants', 'Nobody is assigned a share of this expense.')
    return issues
  }

  const seen = new Set<string>()
  let sharesTotal = 0
  let sharesValid = true
  for (const split of splits) {
    if (!memberIds.has(split.memberId)) {
      add('missing-participant', 'A person sharing this expense is no longer part of this trip.')
    }
    if (seen.has(split.memberId)) add('duplicate-participant', 'The same person has more than one share.')
    seen.add(split.memberId)
    if (!isNonNegativeMinorAmount(split.amountMinor)) {
      sharesValid = false
      add('invalid-share', 'A share is negative or not a whole number of minor units.')
    } else {
      sharesTotal += split.amountMinor
    }
  }

  if (sharesValid && isPositiveMinorAmount(expense.amountMinor) && sharesTotal !== expense.amountMinor) {
    add('split-mismatch', 'The shares do not add up to the expense total.')
  }

  return issues
}

export function validateSettlement(
  settlement: TripSettlement,
  memberIds: ReadonlySet<string>,
  currency: string,
): SettlementIssue[] {
  const issues: SettlementIssue[] = []
  const add = (code: SettlementIssueCode, message: string) =>
    issues.push({ settlementId: settlement.id, code, message })

  if (!isPositiveMinorAmount(settlement.amountMinor)) add('invalid-amount', 'The amount must be greater than zero.')
  if (settlement.currency !== currency) add('currency-mismatch', `Recorded in ${settlement.currency}, not ${currency}.`)
  if (!memberIds.has(settlement.fromMemberId) || !memberIds.has(settlement.toMemberId)) {
    add('missing-member', 'One of the people in this settlement is no longer part of this trip.')
  }
  if (settlement.fromMemberId === settlement.toMemberId) add('self-transfer', 'A person cannot settle with themselves.')
  return issues
}

/**
 * Computes every member's balance. Invalid expenses and settlements are never
 * silently applied: they are excluded and reported so the UI can ask for a fix.
 * All members — including planned travellers whose invitation is pending — are
 * included, because saved expense shares may reference them.
 */
export function computeTripBalances(ledger: LedgerInput): TripBalanceSummary {
  const memberIds = new Set(ledger.members.map((member) => member.id))
  const byMember = new Map<string, MemberBalance>()
  for (const member of ledger.members) {
    if (byMember.has(member.id)) continue
    byMember.set(member.id, {
      memberId: member.id,
      paidMinor: 0,
      shareMinor: 0,
      settlementsSentMinor: 0,
      settlementsReceivedMinor: 0,
      netBeforeSettlementsMinor: 0,
      netMinor: 0,
    })
  }

  const expenseIssues: ExpenseIssue[] = []
  let totalSpentMinor = 0
  let includedExpenseCount = 0

  for (const expense of ledger.expenses) {
    const issues = validateExpense(expense, memberIds, ledger.currency)
    if (issues.length > 0) {
      expenseIssues.push(...issues)
      continue
    }
    const payer = byMember.get(expense.paidByMemberId)!
    payer.paidMinor = safeAdd(payer.paidMinor, expense.amountMinor)
    for (const split of expense.splits) {
      const participant = byMember.get(split.memberId)!
      participant.shareMinor = safeAdd(participant.shareMinor, split.amountMinor)
    }
    totalSpentMinor = safeAdd(totalSpentMinor, expense.amountMinor)
    includedExpenseCount += 1
  }

  const settlementIssues: SettlementIssue[] = []
  let totalSettledMinor = 0
  for (const settlement of ledger.settlements) {
    if (settlement.status !== 'recorded') continue
    const issues = validateSettlement(settlement, memberIds, ledger.currency)
    if (issues.length > 0) {
      settlementIssues.push(...issues)
      continue
    }
    const sender = byMember.get(settlement.fromMemberId)!
    const recipient = byMember.get(settlement.toMemberId)!
    sender.settlementsSentMinor = safeAdd(sender.settlementsSentMinor, settlement.amountMinor)
    recipient.settlementsReceivedMinor = safeAdd(recipient.settlementsReceivedMinor, settlement.amountMinor)
    totalSettledMinor = safeAdd(totalSettledMinor, settlement.amountMinor)
  }

  const balances = [...byMember.values()].map((balance) => {
    const netBeforeSettlementsMinor = balance.paidMinor - balance.shareMinor
    return {
      ...balance,
      netBeforeSettlementsMinor,
      netMinor: netBeforeSettlementsMinor + balance.settlementsSentMinor - balance.settlementsReceivedMinor,
    }
  })

  return {
    currency: ledger.currency,
    balances,
    totalSpentMinor,
    includedExpenseCount,
    expenseIssues,
    settlementIssues,
    totalSettledMinor,
    reconciled: balances.reduce((sum, balance) => sum + balance.netMinor, 0) === 0,
  }
}

export type BalanceDirection = 'owed' | 'owes' | 'settled'

export function balanceDirection(netMinor: number): BalanceDirection {
  if (netMinor > 0) return 'owed'
  if (netMinor < 0) return 'owes'
  return 'settled'
}
