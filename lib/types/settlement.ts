/** A transfer proposed by the debt-simplification algorithm. */
export interface SuggestedTransfer {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
  currency: string
}

/** A manually confirmed repayment. TripSplit records it but never moves money. */
export interface TripSettlement extends SuggestedTransfer {
  id: string
  /** ISO calendar date (YYYY-MM-DD) on which the payment was confirmed. */
  date: string
  /** ISO timestamp the payment was recorded. */
  createdAt: string
  /** ISO timestamp of the latest update; optional for older locally saved records. */
  updatedAt?: string
  status: 'recorded' | 'voided'
  notes?: string
  /** ISO timestamp the record was voided, when applicable. */
  voidedAt?: string
  /** Firebase UID that recorded the payment. */
  createdBy?: string
  /** Firebase UID that last changed the record. */
  updatedBy?: string
}
