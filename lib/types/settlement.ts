/**
 * A manually confirmed repayment between two trip members. TripSplit never moves
 * money: a settlement only records that the group says a transfer happened.
 */
export type SettlementStatus = 'recorded' | 'voided'

export interface TripSettlement {
  id: string
  fromMemberId: string
  toMemberId: string
  /** Integer amount in the currency's smallest unit (paise, cents, etc.). */
  amountMinor: number
  currency: string
  /** `YYYY-MM-DD` date the payment was confirmed. */
  date: string
  status: SettlementStatus
  notes?: string
  createdAt: string
  updatedAt: string
  /** ISO timestamp the record was voided; voided settlements no longer affect balances. */
  voidedAt?: string
}

/** A transfer the debt-simplification algorithm proposes to settle outstanding balances. */
export interface SuggestedTransfer {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
  currency: string
}
