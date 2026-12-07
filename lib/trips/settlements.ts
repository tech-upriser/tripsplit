import {
  computeTripBalances,
  isIsoDate,
  isPositiveMinorAmount,
  type LedgerInput,
} from '@/lib/trips/balances'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'

export interface NetBalance {
  memberId: string
  netMinor: number
}

interface Party {
  memberId: string
  remaining: number
}

function byRemainingDesc(a: Party, b: Party) {
  return b.remaining - a.remaining || a.memberId.localeCompare(b.memberId)
}

/** Produces a deterministic, low-payment plan using exact integer minor units. */
export function simplifyDebts(balances: readonly NetBalance[], currency: string): SuggestedTransfer[] {
  const seen = new Set<string>()
  let sum = 0

  for (const balance of balances) {
    if (!Number.isSafeInteger(balance.netMinor)) {
      throw new RangeError('Balance for ' + balance.memberId + ' must be an integer amount in minor units.')
    }
    if (seen.has(balance.memberId)) throw new Error('Duplicate balance for ' + balance.memberId + '.')
    seen.add(balance.memberId)
    sum += balance.netMinor
    if (!Number.isSafeInteger(sum)) throw new RangeError('Combined balances are too large to calculate safely.')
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
    let exactPair: { debtor: Party; creditor: Party } | undefined

    for (const candidate of debtors) {
      const exact = creditors.find((party) => party.remaining === candidate.remaining)
      if (exact) {
        exactPair = { debtor: candidate, creditor: exact }
        break
      }
    }
    if (exactPair) {
      debtor = exactPair.debtor
      creditor = exactPair.creditor
    }

    const amountMinor = Math.min(debtor.remaining, creditor.remaining)
    if (!isPositiveMinorAmount(amountMinor)) {
      throw new RangeError('A settlement amount must be a positive safe integer.')
    }

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountMinor,
      currency,
    })
    debtor.remaining -= amountMinor
    creditor.remaining -= amountMinor

    debtors = debtors.filter((party) => party.remaining > 0)
    creditors = creditors.filter((party) => party.remaining > 0)
  }

  return transfers
}

export function buildSettlementPlan(ledger: LedgerInput): SuggestedTransfer[] {
  const summary = computeTripBalances(ledger)
  if (!summary.reconciled) return []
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

export function recordSuggestedSettlement(
  ledger: LedgerInput,
  suggestion: SuggestedTransfer,
  options: { id: string; now: string; date: string; notes?: string },
): SettlementMutationResult {
  const memberIds = new Set(ledger.members.map((member) => member.id))
  const validNow = typeof options.now === 'string' && Number.isFinite(new Date(options.now).getTime())

  if (
    !isPositiveMinorAmount(suggestion.amountMinor) ||
    suggestion.fromMemberId === suggestion.toMemberId ||
    !memberIds.has(suggestion.fromMemberId) ||
    !memberIds.has(suggestion.toMemberId) ||
    suggestion.currency !== ledger.currency ||
    !options.id.trim() ||
    !validNow ||
    !isIsoDate(options.date) ||
    ledger.settlements.some((settlement) => settlement.id === options.id)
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

export function voidSettlement(
  settlements: readonly TripSettlement[],
  settlementId: string,
  now: string,
): SettlementMutationResult {
  const current = settlements.find((settlement) => settlement.id === settlementId)
  if (!current) {
    return { ok: false, code: 'not-found', message: 'This settlement could not be found.' }
  }
  if (current.status === 'voided') {
    return { ok: false, code: 'already-voided', message: 'This settlement has already been voided.' }
  }
  if (!now.trim() || !Number.isFinite(new Date(now).getTime())) {
    return { ok: false, code: 'invalid', message: 'A valid timestamp is required to undo this settlement.' }
  }

  const voided: TripSettlement = { ...current, status: 'voided', voidedAt: now, updatedAt: now }
  return {
    ok: true,
    settlement: voided,
    settlements: settlements.map((settlement) => (settlement.id === settlementId ? voided : settlement)),
  }
}
