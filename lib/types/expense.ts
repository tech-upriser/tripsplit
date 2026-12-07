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
  /** Exact ISO timestamp when the cost was incurred; optional for legacy records. */
  incurredAt?: string
  /** Admin-approved participants outside their membership window. */
  includedMemberIdsOverride?: string[]
  /** Firebase UID that created the record. */
  createdBy?: string
  /** Firebase UID that last edited the record. */
  updatedBy?: string
  splitType: SplitType
  splits: TripExpenseSplit[]
  notes?: string
  createdAt: string
  updatedAt: string
}
