import type { ExpenseCategory, SplitType } from '@/lib/types/trip'

export interface TripExpenseSplit {
  memberId: string
  /** Share in the currency's smallest unit (paise, cents, etc.). */
  amountMinor: number
}

export interface TripExpense {
  id: string
  title: string
  amountMinor: number
  currency: string
  category: ExpenseCategory
  paidByMemberId: string
  date: string
  splitType: SplitType
  splits: TripExpenseSplit[]
  notes?: string
  createdAt: string
  updatedAt: string
}
