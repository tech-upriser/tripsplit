import { computeTripBalances, validateExpense, type LedgerInput, type TripBalanceSummary } from '@/lib/trips/balances'
import { simplifyDebts } from '@/lib/trips/settlements'
import type { SuggestedTransfer } from '@/lib/types/settlement'
import type { ExpenseCategory } from '@/lib/types/trip'

export interface CategoryTotal {
  category: ExpenseCategory
  amountMinor: number
  count: number
}

export interface DayTotal {
  /** `YYYY-MM-DD` */
  date: string
  amountMinor: number
  count: number
}

export interface TripReport {
  summary: TripBalanceSummary
  /** Largest category first. Only categories with spending are listed. */
  categories: CategoryTotal[]
  /** Oldest day first. Only days with spending are listed. */
  days: DayTotal[]
  /** Minimised transfers that clear the outstanding balances. */
  plan: SuggestedTransfer[]
}

/** Deterministic trip analysis. Only expenses that pass validation are counted, matching the balances. */
export function buildTripReport(ledger: LedgerInput): TripReport {
  const summary = computeTripBalances(ledger)
  const memberIds = new Set(ledger.members.map((member) => member.id))
  const byCategory = new Map<ExpenseCategory, CategoryTotal>()
  const byDay = new Map<string, DayTotal>()

  for (const expense of ledger.expenses) {
    if (validateExpense(expense, memberIds, ledger.currency).length > 0) continue

    const category = byCategory.get(expense.category) ?? { category: expense.category, amountMinor: 0, count: 0 }
    category.amountMinor += expense.amountMinor
    category.count += 1
    byCategory.set(expense.category, category)

    const day = byDay.get(expense.date) ?? { date: expense.date, amountMinor: 0, count: 0 }
    day.amountMinor += expense.amountMinor
    day.count += 1
    byDay.set(expense.date, day)
  }

  return {
    summary,
    categories: [...byCategory.values()].sort(
      (a, b) => b.amountMinor - a.amountMinor || a.category.localeCompare(b.category),
    ),
    days: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    plan: summary.reconciled
      ? simplifyDebts(
          summary.balances.map((balance) => ({ memberId: balance.memberId, netMinor: balance.netMinor })),
          ledger.currency,
        )
      : [],
  }
}
