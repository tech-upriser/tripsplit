import type { TripExpense } from '../types/expense'
import type { TripSettlement } from '../types/settlement'
import type { TripWorkspaceMember } from '../types/trip'

export interface LedgerInput {
  currency: string
  members: Pick<TripWorkspaceMember, 'id'>[]
  expenses: TripExpense[]
  settlements: TripSettlement[]
}

export interface MemberBalance {
  memberId: string
  /** Total amount this member paid for valid shared expenses. */
  paidMinor: number
  /** Total amount allocated to this member by valid expense splits. */
  shareMinor: number
  /** Positive means the member should receive money; negative means they owe. */
  netMinor: number
}

export interface ExpenseIssue {
  expenseId: string
  title: string
  code: 'invalid-amount' | 'currency-mismatch' | 'unknown-payer' | 'empty-split' | 'unknown-member' | 'duplicate-member' | 'invalid-share' | 'split-mismatch' | 'invalid-date' | 'invalid-title'
  message: string
}

export interface TripBalanceSummary {
  currency: string
  totalSpentMinor: number
  includedExpenseCount: number
  balances: MemberBalance[]
  expenseIssues: ExpenseIssue[]
  /** False when the ledger cannot be safely reconciled. */
  reconciled: boolean
}

export function validateExpense(
  expense: TripExpense,
  memberIds: Set<string>,
  currency: string,
): ExpenseIssue[] {
  const issues: ExpenseIssue[] = []
  const add = (code: ExpenseIssue['code'], message: string) => {
    issues.push({ expenseId: expense.id, title: expense.title || 'Untitled expense', code, message })
  }

  if (!Number.isSafeInteger(expense.amountMinor) || expense.amountMinor <= 0) {
    add('invalid-amount', 'The expense amount must be a positive whole number of minor currency units.')
  }
  if (expense.currency !== currency) {
    add('currency-mismatch', `This expense uses ${expense.currency}, but this trip is set to ${currency}.`)
  }
  if (!expense.paidByMemberId || !memberIds.has(expense.paidByMemberId)) {
    add('unknown-payer', 'The person who paid is not a current trip member.')
  }
  if (!expense.title.trim()) {
    add('invalid-title', 'Add a description before including this expense in the balances.')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense.date)) {
    add('invalid-date', 'The expense needs a valid calendar date.')
  }
  if (!Array.isArray(expense.splits) || expense.splits.length === 0) {
    add('empty-split', 'Choose at least one member to share this expense.')
    return issues
  }

  const seen = new Set<string>()
  let splitTotal = 0
  let validSplitTotal = true

  for (const split of expense.splits) {
    if (!split.memberId || !memberIds.has(split.memberId)) {
      add('unknown-member', 'A person included in this split is not a current trip member.')
    }
    if (seen.has(split.memberId)) {
      add('duplicate-member', 'A person can appear only once in an expense split.')
    }
    seen.add(split.memberId)

    if (!Number.isSafeInteger(split.amountMinor) || split.amountMinor < 0) {
      add('invalid-share', 'Every share must be a valid non-negative amount in minor currency units.')
      validSplitTotal = false
    } else {
      splitTotal += split.amountMinor
      if (!Number.isSafeInteger(splitTotal)) validSplitTotal = false
    }
  }

  if (validSplitTotal && splitTotal !== expense.amountMinor) {
    add('split-mismatch', 'The individual shares do not add up to the full expense amount.')
  }

  return issues
}

export function computeTripBalances(ledger: LedgerInput): TripBalanceSummary {
  const memberIds = new Set(ledger.members.map((member) => member.id))
  const totals = new Map<string, { paidMinor: number; shareMinor: number }>()
  for (const member of ledger.members) {
    if (!totals.has(member.id)) totals.set(member.id, { paidMinor: 0, shareMinor: 0 })
  }

  const expenseIssues: ExpenseIssue[] = []
  let totalSpentMinor = 0
  let includedExpenseCount = 0
  let safeTotals = true

  for (const expense of ledger.expenses) {
    const issues = validateExpense(expense, memberIds, ledger.currency)
    if (issues.length > 0) {
      expenseIssues.push(...issues)
      continue
    }

    const payer = totals.get(expense.paidByMemberId)
    if (!payer) continue
    payer.paidMinor += expense.amountMinor
    totalSpentMinor += expense.amountMinor
    includedExpenseCount += 1

    for (const split of expense.splits) {
      const member = totals.get(split.memberId)
      if (member) member.shareMinor += split.amountMinor
    }
  }

  for (const total of totals.values()) {
    if (!Number.isSafeInteger(total.paidMinor) || !Number.isSafeInteger(total.shareMinor)) safeTotals = false
  }
  if (!Number.isSafeInteger(totalSpentMinor)) safeTotals = false

  const balances: MemberBalance[] = ledger.members.map((member) => {
    const total = totals.get(member.id) ?? { paidMinor: 0, shareMinor: 0 }
    return {
      memberId: member.id,
      paidMinor: total.paidMinor,
      shareMinor: total.shareMinor,
      netMinor: total.paidMinor - total.shareMinor,
    }
  })

  let validSettlements = true
  for (const settlement of ledger.settlements) {
    if (settlement.status === 'voided') continue
    const from = balances.find((balance) => balance.memberId === settlement.fromMemberId)
    const to = balances.find((balance) => balance.memberId === settlement.toMemberId)
    if (
      !from ||
      !to ||
      from === to ||
      settlement.currency !== ledger.currency ||
      !Number.isSafeInteger(settlement.amountMinor) ||
      settlement.amountMinor <= 0
    ) {
      validSettlements = false
      continue
    }
    from.netMinor += settlement.amountMinor
    to.netMinor -= settlement.amountMinor
  }

  const netTotal = balances.reduce((sum, balance) => sum + balance.netMinor, 0)
  const balancesSafe = balances.every((balance) => Number.isSafeInteger(balance.netMinor))

  return {
    currency: ledger.currency,
    totalSpentMinor,
    includedExpenseCount,
    balances,
    expenseIssues,
    reconciled: safeTotals && validSettlements && balancesSafe && netTotal === 0,
  }
}

export function balanceDirection(netMinor: number): 'owed' | 'owes' | 'settled' {
  if (netMinor > 0) return 'owed'
  if (netMinor < 0) return 'owes'
  return 'settled'
}
