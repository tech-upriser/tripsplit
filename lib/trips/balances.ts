import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'

export interface LedgerInput {
  currency: string
  members: readonly { id: string }[]
  expenses: readonly TripExpense[]
  settlements: readonly TripSettlement[]
}

export interface MemberBalance {
  memberId: string
  paidMinor: number
  shareMinor: number
  settlementsSentMinor: number
  settlementsReceivedMinor: number
  netBeforeSettlementsMinor: number
  netMinor: number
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
  | 'invalid-date'
  | 'invalid-title'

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
  | 'invalid-date'
  | 'invalid-status'
  | 'duplicate-settlement'

export interface SettlementIssue {
  settlementId: string
  code: SettlementIssueCode
  message: string
}

export interface TripBalanceSummary {
  currency: string
  balances: MemberBalance[]
  totalSpentMinor: number
  includedExpenseCount: number
  expenseIssues: ExpenseIssue[]
  settlementIssues: SettlementIssue[]
  totalSettledMinor: number
  reconciled: boolean
}

export function isPositiveMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function isNonNegativeMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00.000Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function safeAdd(a: number, b: number) {
  const total = a + b
  if (!Number.isSafeInteger(total)) throw new RangeError('Amount is too large to calculate safely.')
  return total
}

export function validateExpense(
  expense: TripExpense,
  memberIds: ReadonlySet<string>,
  currency: string,
): ExpenseIssue[] {
  const issues: ExpenseIssue[] = []
  const title = typeof expense.title === 'string' ? expense.title : ''
  const add = (code: ExpenseIssueCode, message: string) =>
    issues.push({ expenseId: expense.id, title: title.trim() || 'Untitled expense', code, message })

  if (!isPositiveMinorAmount(expense.amountMinor)) {
    add('invalid-amount', 'The amount must be a whole number of minor units greater than zero.')
  }
  if (expense.currency !== currency) {
    add('currency-mismatch', 'Recorded in ' + expense.currency + ', but the trip uses ' + currency + '.')
  }
  if (!memberIds.has(expense.paidByMemberId)) {
    add('missing-payer', 'The person who paid is no longer part of this trip.')
  }
  if (!title.trim()) {
    add('invalid-title', 'Add a description before including this expense in the balances.')
  }
  if (!isIsoDate(expense.date)) {
    add('invalid-date', 'The expense needs a valid calendar date.')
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
    if (!split || typeof split !== 'object') {
      add('invalid-share', 'A share is not a valid expense split.')
      sharesValid = false
      continue
    }
    const memberId = typeof split.memberId === 'string' ? split.memberId : ''
    if (!memberIds.has(memberId)) {
      add('missing-participant', 'A person sharing this expense is no longer part of this trip.')
    }
    if (seen.has(memberId)) {
      add('duplicate-participant', 'The same person has more than one share.')
    }
    seen.add(memberId)
    if (!isNonNegativeMinorAmount(split.amountMinor)) {
      sharesValid = false
      add('invalid-share', 'A share is negative or not a whole number of minor units.')
    } else {
      sharesTotal += split.amountMinor
      if (!Number.isSafeInteger(sharesTotal)) {
        sharesValid = false
        add('invalid-share', 'The combined shares are too large to calculate safely.')
      }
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

  if (!isPositiveMinorAmount(settlement.amountMinor)) {
    add('invalid-amount', 'The amount must be greater than zero.')
  }
  if (settlement.currency !== currency) {
    add('currency-mismatch', 'Recorded in ' + settlement.currency + ', not ' + currency + '.')
  }
  if (!memberIds.has(settlement.fromMemberId) || !memberIds.has(settlement.toMemberId)) {
    add('missing-member', 'One of the people in this settlement is no longer part of this trip.')
  }
  if (settlement.fromMemberId === settlement.toMemberId) {
    add('self-transfer', 'A person cannot settle with themselves.')
  }
  if (!isIsoDate(settlement.date)) {
    add('invalid-date', 'The settlement needs a valid calendar date.')
  }
  if (settlement.status !== 'recorded' && settlement.status !== 'voided') {
    add('invalid-status', 'The settlement status is not recognised.')
  }
  return issues
}

/** Invalid ledger entries are excluded and surfaced; settlement suggestions are disabled until the ledger is clean. */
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
  const seenSettlementIds = new Set<string>()
  let totalSettledMinor = 0

  for (const settlement of ledger.settlements) {
    if (seenSettlementIds.has(settlement.id)) {
      settlementIssues.push({
        settlementId: settlement.id,
        code: 'duplicate-settlement',
        message: 'More than one settlement record uses this ID. Only the first record is considered.',
      })
      continue
    }
    seenSettlementIds.add(settlement.id)

    if (settlement.status === 'voided') continue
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
    const netBeforeSettlementsMinor = safeAdd(balance.paidMinor, -balance.shareMinor)
    const netAfterSent = safeAdd(netBeforeSettlementsMinor, balance.settlementsSentMinor)
    return {
      ...balance,
      netBeforeSettlementsMinor,
      netMinor: safeAdd(netAfterSent, -balance.settlementsReceivedMinor),
    }
  })

  let netTotal = 0
  let balancesSafe = true
  for (const balance of balances) {
    if (!Number.isSafeInteger(balance.netMinor)) balancesSafe = false
    try {
      netTotal = safeAdd(netTotal, balance.netMinor)
    } catch {
      balancesSafe = false
    }
  }

  return {
    currency: ledger.currency,
    balances,
    totalSpentMinor,
    includedExpenseCount,
    expenseIssues,
    settlementIssues,
    totalSettledMinor,
    reconciled:
      balancesSafe &&
      expenseIssues.length === 0 &&
      settlementIssues.length === 0 &&
      netTotal === 0,
  }
}

export type BalanceDirection = 'owed' | 'owes' | 'settled'

export function balanceDirection(netMinor: number): BalanceDirection {
  if (netMinor > 0) return 'owed'
  if (netMinor < 0) return 'owes'
  return 'settled'
}
