/** A suggested payment between two members, expressed in the currency's smallest unit. */
export interface SuggestedTransfer {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
  currency: string
}

/** A manual record that two members have settled a suggested transfer. */
export interface TripSettlement extends SuggestedTransfer {
  id: string
  /** ISO date (`YYYY-MM-DD`) on which the payment was made. */
  date: string
  /** ISO timestamp the payment was recorded. */
  createdAt: string
  status: 'recorded' | 'voided'
  /** ISO timestamp the record was undone, when applicable. */
  voidedAt?: string
}
