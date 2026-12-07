import { computeTripBalances, type LedgerInput } from './balances'
import type { SuggestedTransfer, TripSettlement } from '../types/settlement'

export type SettlementMutationResult =
  | { ok: true; settlements: TripSettlement[] }
  | { ok: false; code: 'not-suggested' | 'not-found' | 'already-voided' | 'invalid-transfer'; message: string }

export interface RecordSettlementOptions {
  id: string
  now: string
  date: string
}

/** Greedily matches creditors and debtors to produce a deterministic low-payment plan. */
export function simplifyDebts(
  balances: { memberId: string; netMinor: number }[],
  currency: string,
): SuggestedTransfer[] {
  const creditors = balances
    .filter((balance) => Number.isSafeInteger(balance.netMinor) && balance.netMinor > 0)
    .map((balance) => ({ memberId: balance.memberId, remaining: balance.netMinor }))
    .sort((a, b) => a.memberId.localeCompare(b.memberId))
  const debtors = balances
    .filter((balance) => Number.isSafeInteger(balance.netMinor) && balance.netMinor < 0)
    .map((balance) => ({ memberId: balance.memberId, remaining: -balance.netMinor }))
    .sort((a, b) => a.memberId.localeCompare(b.memberId))

  const transfers: SuggestedTransfer[] = []
  let debtorIndex = 0
  let creditorIndex = 0

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]!
    const creditor = creditors[creditorIndex]!
    const amountMinor = Math.min(debtor.remaining, creditor.remaining)

    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) break

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountMinor,
      currency,
    })
    debtor.remaining -= amountMinor
    creditor.remaining -= amountMinor

    if (debtor.remaining === 0) debtorIndex += 1
    if (creditor.remaining === 0) creditorIndex += 1
  }

  return transfers
}

export function buildSettlementPlan(ledger: LedgerInput): SuggestedTransfer[] {
  const summary = computeTripBalances(ledger)
  return summary.reconciled ? simplifyDebts(summary.balances, ledger.currency) : []
}

export function recordSuggestedSettlement(
  ledger: LedgerInput,
  transfer: SuggestedTransfer,
  options: RecordSettlementOptions,
): SettlementMutationResult {
  const validTransfer =
    transfer.currency === ledger.currency &&
    transfer.fromMemberId !== transfer.toMemberId &&
    Number.isSafeInteger(transfer.amountMinor) &&
    transfer.amountMinor > 0 &&
    Boolean(options.id.trim()) &&
    Boolean(options.now.trim()) &&
    /^\d{4}-\d{2}-\d{2}$/.test(options.date)

  if (!validTransfer) {
    return { ok: false, code: 'invalid-transfer', message: 'This payment record is not valid.' }
  }

  const stillSuggested = buildSettlementPlan(ledger).some((suggestion) =>
    suggestion.fromMemberId === transfer.fromMemberId &&
    suggestion.toMemberId === transfer.toMemberId &&
    suggestion.amountMinor === transfer.amountMinor &&
    suggestion.currency === transfer.currency,
  )
  if (!stillSuggested) {
    return {
      ok: false,
      code: 'not-suggested',
      message: 'This payment is no longer part of the current settlement plan. Refresh the balances and try again.',
    }
  }
  if (ledger.settlements.some((settlement) => settlement.id === options.id)) {
    return { ok: false, code: 'invalid-transfer', message: 'This payment has already been recorded.' }
  }

  const settlement: TripSettlement = {
    ...transfer,
    id: options.id,
    date: options.date,
    createdAt: options.now,
    status: 'recorded',
  }

  return { ok: true, settlements: [...ledger.settlements, settlement] }
}

export function voidSettlement(
  settlements: TripSettlement[],
  settlementId: string,
  now: string,
): SettlementMutationResult {
  const existing = settlements.find((settlement) => settlement.id === settlementId)
  if (!existing) {
    return { ok: false, code: 'not-found', message: 'This payment record could not be found.' }
  }
  if (existing.status === 'voided') {
    return { ok: false, code: 'already-voided', message: 'This payment has already been undone.' }
  }
  if (!now.trim()) {
    return { ok: false, code: 'invalid-transfer', message: 'A timestamp is required to undo this payment.' }
  }

  return {
    ok: true,
    settlements: settlements.map((settlement) =>
      settlement.id === settlementId
        ? { ...settlement, status: 'voided', voidedAt: now }
        : settlement,
    ),
  }
}
