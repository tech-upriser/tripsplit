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

/**
 * Exact subset-partition search is used for normal trip sizes. The minimum
 * transfer problem is combinatorial; for more than 14 non-zero balances we
 * retain a deterministic greedy fallback to avoid an exponential UI stall.
 */
const EXACT_OPTIMAL_PARTITION_LIMIT = 14

function greedyTransfers(balances: readonly NetBalance[], currency: string): SuggestedTransfer[] {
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

    transfers.push({ fromMemberId: debtor.memberId, toMemberId: creditor.memberId, amountMinor, currency })
    debtor.remaining -= amountMinor
    creditor.remaining -= amountMinor
    debtors = debtors.filter((party) => party.remaining > 0)
    creditors = creditors.filter((party) => party.remaining > 0)
  }
  return transfers
}

/**
 * Finds a maximum partition of the non-zero balances into zero-sum groups.
 * A zero-sum group of k non-zero people needs exactly k - 1 transfers when
 * it cannot be split into smaller zero-sum groups. Maximising group count
 * therefore minimises the total number of payments.
 */
function findMinimumTransferGroups(balances: readonly NetBalance[]): NetBalance[][] {
  const active = balances
    .filter((balance) => balance.netMinor !== 0)
    .slice()
    .sort((a, b) => a.memberId.localeCompare(b.memberId))
  const count = active.length
  if (count === 0) return []
  if (count > EXACT_OPTIMAL_PARTITION_LIMIT) return [active]

  const stateCount = 1 << count
  const subsetSums = new Array<bigint>(stateCount)
  subsetSums[0] = BigInt(0)

  for (let mask = 1; mask < stateCount; mask += 1) {
    const lowestBit = mask & -mask
    const index = 31 - Math.clz32(lowestBit)
    subsetSums[mask] = subsetSums[mask ^ lowestBit]! + BigInt(active[index]!.netMinor)
  }

  const bestGroupCount = new Int8Array(stateCount)
  bestGroupCount.fill(-1)
  bestGroupCount[0] = 0
  const chosenGroup = new Int32Array(stateCount)

  for (let mask = 1; mask < stateCount; mask += 1) {
    if (subsetSums[mask] !== BigInt(0)) continue
    const firstBit = mask & -mask
    let best = -1
    let bestSubset = 0

    // Anchor every candidate group on the first remaining member to avoid
    // exploring the same partition in different group orders.
    for (let subset = mask; subset > 0; subset = (subset - 1) & mask) {
      if ((subset & firstBit) === 0 || subsetSums[subset] !== BigInt(0)) continue
      const remainder = mask ^ subset
      const remainderGroups = bestGroupCount[remainder]!
      if (remainderGroups < 0) continue
      const candidate = remainderGroups + 1
      if (candidate > best) {
        best = candidate
        bestSubset = subset
      }
    }

    bestGroupCount[mask] = best
    chosenGroup[mask] = bestSubset
  }

  const groups: NetBalance[][] = []
  let remainingMask = stateCount - 1
  while (remainingMask !== 0) {
    const groupMask = chosenGroup[remainingMask]!
    if (groupMask === 0) throw new Error('Could not construct a complete minimum-payment partition.')
    const group = active.filter((_, index) => (groupMask & (1 << index)) !== 0)
    groups.push(group)
    remainingMask ^= groupMask
  }
  return groups
}

/** Produces a deterministic, globally minimum transfer count for up to 14 debtors/creditors. */
export function simplifyDebts(balances: readonly NetBalance[], currency: string): SuggestedTransfer[] {
  const seen = new Set<string>()
  let sum = BigInt(0)

  for (const balance of balances) {
    if (!Number.isSafeInteger(balance.netMinor)) {
      throw new RangeError('Balance for ' + balance.memberId + ' must be an integer amount in minor units.')
    }
    if (seen.has(balance.memberId)) throw new Error('Duplicate balance for ' + balance.memberId + '.')
    seen.add(balance.memberId)
    sum += BigInt(balance.netMinor)
  }
  if (sum !== BigInt(0)) throw new Error('Balances must sum to zero before they can be settled.')

  const activeCount = balances.filter((balance) => balance.netMinor !== 0).length
  if (activeCount > EXACT_OPTIMAL_PARTITION_LIMIT) {
    return greedyTransfers(balances, currency)
  }

  return findMinimumTransferGroups(balances).flatMap((group) => greedyTransfers(group, currency))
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
