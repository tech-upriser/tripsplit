import { computeTripBalances, isPositiveMinorAmount, type LedgerInput } from '@/lib/trips/balances'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'

export interface NetBalance {
  memberId: string
  netMinor: number
}

interface Party {
  memberId: string
  remaining: number
}

/** Largest outstanding amount first; ties broken by member id so output is deterministic. */
function byRemainingDesc(a: Party, b: Party) {
  return b.remaining - a.remaining || (a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0)
}

/**
 * Turns net balances into the fewest practical transfers.
 *
 * 1. Split members into creditors (net > 0) and debtors (net < 0).
 * 2. Sort each side by outstanding amount (desc), then member id.
 * 3. If a debtor owes exactly what a creditor is owed, pair them — one transfer
 *    clears both people.
 * 4. Otherwise pair the largest debtor with the largest creditor and transfer
 *    the smaller of the two amounts.
 * 5. Repeat until every balance is zero.
 *
 * Every step clears at least one person, so the plan never has more than
 * (people with a non-zero balance − 1) transfers, and nobody both pays and receives.
 * Amounts stay integers, so no rounding error can appear.
 */
export function simplifyDebts(balances: readonly NetBalance[], currency: string): SuggestedTransfer[] {
  const seen = new Set<string>()
  let sum = 0
  for (const balance of balances) {
    if (!Number.isSafeInteger(balance.netMinor)) {
      throw new RangeError(`Balance for ${balance.memberId} must be an integer amount in minor units.`)
    }
    if (seen.has(balance.memberId)) throw new Error(`Duplicate balance for ${balance.memberId}.`)
    seen.add(balance.memberId)
    sum += balance.netMinor
  }
  if (sum !== 0) throw new Error('Balances must sum to zero before they can be settled.')

  let creditors: Party[] = balances
    .filter((balance) => balance.netMinor > 0)
    .map((balance) => ({ memberId: balance.memberId, remaining: balance.netMinor }))
  let debtors: Party[] = balances
    .filter((balance) => balance.netMinor < 0)
    .map((balance) => ({ memberId: balance.memberId, remaining: -balance.netMinor }))

  const transfers: SuggestedTransfer[] = []

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byRemainingDesc)
    debtors.sort(byRemainingDesc)

    let debtor = debtors[0]!
    let creditor = creditors[0]!
    for (const candidate of debtors) {
      const exact = creditors.find((party) => party.remaining === candidate.remaining)
      if (exact) {
        debtor = candidate
        creditor = exact
        break
      }
    }

    const amountMinor = Math.min(debtor.remaining, creditor.remaining)
    transfers.push({ fromMemberId: debtor.memberId, toMemberId: creditor.memberId, amountMinor, currency })
    debtor.remaining -= amountMinor
    creditor.remaining -= amountMinor

    debtors = debtors.filter((party) => party.remaining > 0)
    creditors = creditors.filter((party) => party.remaining > 0)
  }

  return transfers
}

/** Outstanding balances after recorded settlements, simplified into a transfer plan. */
export function buildSettlementPlan(ledger: LedgerInput): SuggestedTransfer[] {
  const summary = computeTripBalances(ledger)
  return simplifyDebts(
    summary.balances.map((balance) => ({ memberId: balance.memberId, netMinor: balance.netMinor })),
    ledger.currency,
  )
}

export function isSameTransfer(a: SuggestedTransfer, b: SuggestedTransfer) {
  return (
    a.fromMemberId === b.fromMemberId &&
    a.toMemberId === b.toMemberId &&
    a.amountMinor === b.amountMinor &&
    a.currency === b.currency
  )
}

export type SettlementMutationResult =
  | { ok: true; settlement: TripSettlement; settlements: TripSettlement[] }
  | { ok: false; code: 'invalid' | 'not-suggested' | 'not-found' | 'already-voided'; message: string }

/**
 * Records a suggested transfer as paid. The suggestion is re-validated against
 * the plan computed from the latest ledger, so a transfer that was already
 * recorded (double click, second tab, stale screen) is rejected instead of
 * being counted twice. Only full suggested amounts can be recorded.
 */
export function recordSuggestedSettlement(
  ledger: LedgerInput,
  suggestion: SuggestedTransfer,
  options: { id: string; now: string; date: string; notes?: string },
): SettlementMutationResult {
  const memberIds = new Set(ledger.members.map((member) => member.id))
  if (
    !isPositiveMinorAmount(suggestion.amountMinor) ||
    suggestion.fromMemberId === suggestion.toMemberId ||
    !memberIds.has(suggestion.fromMemberId) ||
    !memberIds.has(suggestion.toMemberId) ||
    suggestion.currency !== ledger.currency
  ) {
    return { ok: false, code: 'invalid', message: 'This settlement is not valid for this trip.' }
  }

  const plan = buildSettlementPlan(ledger)
  if (!plan.some((transfer) => isSameTransfer(transfer, suggestion))) {
    return {
      ok: false,
      code: 'not-suggested',
      message: 'This settlement has already been recorded or the balances have changed. Review the updated plan.',
    }
  }

  const settlement: TripSettlement = {
    id: options.id,
    fromMemberId: suggestion.fromMemberId,
    toMemberId: suggestion.toMemberId,
    amountMinor: suggestion.amountMinor,
    currency: suggestion.currency,
    date: options.date,
    status: 'recorded',
    notes: options.notes?.trim() || undefined,
    createdAt: options.now,
    updatedAt: options.now,
  }
  return { ok: true, settlement, settlements: [...ledger.settlements, settlement] }
}

/** Voids a recorded settlement. The record is kept in history but no longer affects balances. */
export function voidSettlement(
  settlements: readonly TripSettlement[],
  settlementId: string,
  now: string,
): SettlementMutationResult {
  const current = settlements.find((settlement) => settlement.id === settlementId)
  if (!current) return { ok: false, code: 'not-found', message: 'This settlement could not be found.' }
  if (current.status === 'voided') {
    return { ok: false, code: 'already-voided', message: 'This settlement has already been voided.' }
  }

  const voided: TripSettlement = { ...current, status: 'voided', voidedAt: now, updatedAt: now }
  return {
    ok: true,
    settlement: voided,
    settlements: settlements.map((settlement) => (settlement.id === settlementId ? voided : settlement)),
  }
}
