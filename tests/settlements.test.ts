import { describe, expect, it } from 'vitest'

import { computeTripBalances } from '@/lib/trips/balances'
import {
  buildSettlementPlan,
  isSameTransfer,
  recordSuggestedSettlement,
  simplifyDebts,
  voidSettlement,
  type NetBalance,
} from '@/lib/trips/settlements'
import type { SuggestedTransfer } from '@/lib/types/settlement'
import {
  applyTransfersToBalances,
  createPrng,
  makeExpense,
  makeLedger,
  makeMembers,
  makeSettlement,
} from './fixtures/ledger-fixtures'

function assertPlanClearsBalances(balances: readonly NetBalance[], transfers: readonly SuggestedTransfer[], currency: string) {
  const seenPairs = new Set<string>()
  for (const transfer of transfers) {
    expect(transfer.fromMemberId).not.toBe(transfer.toMemberId)
    expect(Number.isSafeInteger(transfer.amountMinor)).toBe(true)
    expect(transfer.amountMinor).toBeGreaterThan(0)
    expect(transfer.currency).toBe(currency)

    const pairKey = `${transfer.fromMemberId}->${transfer.toMemberId}`
    expect(seenPairs.has(pairKey), `Duplicate transfer pair ${pairKey}`).toBe(false)
    seenPairs.add(pairKey)
  }

  const after = applyTransfersToBalances(balances, transfers)
  for (const [memberId, net] of after.entries()) {
    expect(net, `Member ${memberId} was not cleared to 0 after settlement plan`).toBe(0)
  }
}

describe('lib/trips/settlements — simplifyDebts engine', () => {
  it('settles a single debtor and a single creditor in one transfer', () => {
    const balances: NetBalance[] = [
      { memberId: 'aman', netMinor: 5_000 },
      { memberId: 'riya', netMinor: -5_000 },
    ]
    const plan = simplifyDebts(balances, 'INR')
    expect(plan).toEqual([
      { fromMemberId: 'riya', toMemberId: 'aman', amountMinor: 5_000, currency: 'INR' },
    ])
    assertPlanClearsBalances(balances, plan, 'INR')
  })

  it('settles multiple debtors and multiple creditors and clears all balances exactly', () => {
    const balances: NetBalance[] = [
      { memberId: 'aman', netMinor: 12_000 },
      { memberId: 'riya', netMinor: 8_000 },
      { memberId: 'karan', netMinor: -7_000 },
      { memberId: 'neha', netMinor: -9_000 },
      { memberId: 'dev', netMinor: -4_000 },
    ]
    const plan = simplifyDebts(balances, 'INR')
    expect(plan.length).toBeGreaterThan(0)
    expect(plan.length).toBeLessThanOrEqual(4)
    assertPlanClearsBalances(balances, plan, 'INR')
  })

  it('eliminates circular debts when derived from equal circular expenses', () => {
    // A pays 3000 for B, B pays 3000 for C, C pays 3000 for A => net 0 for all
    const ledger = makeLedger({
      members: makeMembers(['a', 'b', 'c']),
      expenses: [
        makeExpense({ id: 'e1', amountMinor: 3_000, paidByMemberId: 'a', splits: [{ memberId: 'b', amountMinor: 3_000 }] }),
        makeExpense({ id: 'e2', amountMinor: 3_000, paidByMemberId: 'b', splits: [{ memberId: 'c', amountMinor: 3_000 }] }),
        makeExpense({ id: 'e3', amountMinor: 3_000, paidByMemberId: 'c', splits: [{ memberId: 'a', amountMinor: 3_000 }] }),
      ],
    })
    expect(buildSettlementPlan(ledger)).toEqual([])

    // Asymmetric circular debt: A pays 5000 for B, B pays 3000 for C, C pays 2000 for A
    // Nets: A = +3000, B = -2000, C = -1000 => B->A 2000, C->A 1000
    const asymmetric = makeLedger({
      members: makeMembers(['a', 'b', 'c']),
      expenses: [
        makeExpense({ id: 'e1', amountMinor: 5_000, paidByMemberId: 'a', splits: [{ memberId: 'b', amountMinor: 5_000 }] }),
        makeExpense({ id: 'e2', amountMinor: 3_000, paidByMemberId: 'b', splits: [{ memberId: 'c', amountMinor: 3_000 }] }),
        makeExpense({ id: 'e3', amountMinor: 2_000, paidByMemberId: 'c', splits: [{ memberId: 'a', amountMinor: 2_000 }] }),
      ],
    })
    const summary = computeTripBalances(asymmetric)
    const plan = buildSettlementPlan(asymmetric)
    expect(plan).toEqual([
      { fromMemberId: 'b', toMemberId: 'a', amountMinor: 2_000, currency: 'INR' },
      { fromMemberId: 'c', toMemberId: 'a', amountMinor: 1_000, currency: 'INR' },
    ])
    assertPlanClearsBalances(summary.balances, plan, 'INR')
  })

  it('handles multiple creditors with different amounts', () => {
    const balances: NetBalance[] = [
      { memberId: 'debtor', netMinor: -10_000 },
      { memberId: 'cred-a', netMinor: 1_500 },
      { memberId: 'cred-b', netMinor: 3_500 },
      { memberId: 'cred-c', netMinor: 5_000 },
    ]
    const plan = simplifyDebts(balances, 'USD')
    expect(plan).toEqual([
      { fromMemberId: 'debtor', toMemberId: 'cred-c', amountMinor: 5_000, currency: 'USD' },
      { fromMemberId: 'debtor', toMemberId: 'cred-b', amountMinor: 3_500, currency: 'USD' },
      { fromMemberId: 'debtor', toMemberId: 'cred-a', amountMinor: 1_500, currency: 'USD' },
    ])
    assertPlanClearsBalances(balances, plan, 'USD')
  })

  it('pairs exact matching debtor and creditor balances directly to reduce transfer count', () => {
    const balances: NetBalance[] = [
      { memberId: 'c1', netMinor: 10_000 },
      { memberId: 'c2', netMinor: 4_000 },
      { memberId: 'd1', netMinor: -10_000 },
      { memberId: 'd2', netMinor: -4_000 },
    ]
    const plan = simplifyDebts(balances, 'INR')
    expect(plan).toEqual([
      { fromMemberId: 'd1', toMemberId: 'c1', amountMinor: 10_000, currency: 'INR' },
      { fromMemberId: 'd2', toMemberId: 'c2', amountMinor: 4_000, currency: 'INR' },
    ])
    assertPlanClearsBalances(balances, plan, 'INR')
  })

  it('finds the global minimum instead of stopping at a greedy five-payment plan', () => {
    const balances: NetBalance[] = [
      { memberId: 'aman', netMinor: 700 },
      { memberId: 'riya', netMinor: 500 },
      { memberId: 'karan', netMinor: 100 },
      { memberId: 'dev', netMinor: -600 },
      { memberId: 'neha', netMinor: -400 },
      { memberId: 'kabir', netMinor: -300 },
    ]

    const plan = simplifyDebts(balances, 'INR')

    // Four transfers are optimal: Dev can settle ₹500 with Riya and ₹100
    // with Karan; Neha and Kabir settle ₹400 and ₹300 with Aman.
    expect(plan).toHaveLength(4)
    assertPlanClearsBalances(balances, plan, 'INR')
  })

  it('returns empty plan for already-settled members and empty balance arrays', () => {
    expect(simplifyDebts([], 'INR')).toEqual([])
    expect(
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: 0 },
          { memberId: 'riya', netMinor: 0 },
        ],
        'INR',
      ),
    ).toEqual([])

    const mixed: NetBalance[] = [
      { memberId: 'settled', netMinor: 0 },
      { memberId: 'cred', netMinor: 2_500 },
      { memberId: 'debt', netMinor: -2_500 },
    ]
    const plan = simplifyDebts(mixed, 'JPY')
    expect(plan).toEqual([{ fromMemberId: 'debt', toMemberId: 'cred', amountMinor: 2_500, currency: 'JPY' }])
    assertPlanClearsBalances(mixed, plan, 'JPY')
  })

  it('throws on invalid non-zero-sum balances, unsafe integers, and duplicate member IDs', () => {
    expect(() =>
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: 5_000 },
          { memberId: 'riya', netMinor: -4_999 },
        ],
        'INR',
      ),
    ).toThrow(/sum to zero/i)

    expect(() =>
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: Number.MAX_SAFE_INTEGER + 1 },
          { memberId: 'riya', netMinor: -(Number.MAX_SAFE_INTEGER + 1) },
        ],
        'INR',
      ),
    ).toThrow(RangeError)

    expect(() =>
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: 10.5 },
          { memberId: 'riya', netMinor: -10.5 },
        ],
        'INR',
      ),
    ).toThrow(RangeError)

    expect(() =>
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: Number.NaN },
          { memberId: 'riya', netMinor: 0 },
        ],
        'INR',
      ),
    ).toThrow(RangeError)

    expect(() =>
      simplifyDebts(
        [
          { memberId: 'aman', netMinor: 500 },
          { memberId: 'aman', netMinor: -500 },
        ],
        'INR',
      ),
    ).toThrow(/duplicate/i)
  })

  it('produces deterministic output for identical inputs across repeated runs', () => {
    const balances: NetBalance[] = [
      { memberId: 'm4', netMinor: -3_000 },
      { memberId: 'm2', netMinor: 3_000 },
      { memberId: 'm1', netMinor: 3_000 },
      { memberId: 'm3', netMinor: -3_000 },
    ]

    const baseline = simplifyDebts(balances, 'INR')
    for (let i = 0; i < 20; i += 1) {
      expect(simplifyDebts(balances, 'INR')).toEqual(baseline)
    }
    assertPlanClearsBalances(balances, baseline, 'INR')
  })

  it('BUG-3 REGRESSION: handles valid safe-integer zero-sum balances regardless of array order without intermediate overflow (see EXPENSE_ENGINE_AUDIT.md)', () => {
    const sixQuadrillion = 6_000_000_000_000_000 // safe integer (< 9.007e15)
    const interleavedOrder: NetBalance[] = [
      { memberId: 'c1', netMinor: sixQuadrillion },
      { memberId: 'd1', netMinor: -sixQuadrillion },
      { memberId: 'c2', netMinor: sixQuadrillion },
      { memberId: 'd2', netMinor: -sixQuadrillion },
    ]
    const groupedOrder: NetBalance[] = [
      { memberId: 'c1', netMinor: sixQuadrillion },
      { memberId: 'c2', netMinor: sixQuadrillion },
      { memberId: 'd1', netMinor: -sixQuadrillion },
      { memberId: 'd2', netMinor: -sixQuadrillion },
    ]

    const interleavedPlan = simplifyDebts(interleavedOrder, 'INR')
    assertPlanClearsBalances(interleavedOrder, interleavedPlan, 'INR')

    // Reordering the exact same valid zero-sum safe-integer balances must not throw RangeError
    expect(
      () => simplifyDebts(groupedOrder, 'INR'),
      'simplifyDebts should not fail with intermediate sum overflow on groupedOrder when interleavedOrder succeeds',
    ).not.toThrow()
  })
})

describe('lib/trips/settlements — buildSettlementPlan & isSameTransfer', () => {
  it('returns an empty plan when the ledger is not reconciled', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya']),
      expenses: [
        makeExpense({ id: 'ok', amountMinor: 4_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] }),
        makeExpense({ id: 'bad', amountMinor: 2_000, currency: 'USD', paidByMemberId: 'aman', participantIds: ['aman', 'riya'] }),
      ],
    })
    expect(buildSettlementPlan(ledger)).toEqual([])
  })

  it('compares transfers across all four fields in isSameTransfer', () => {
    const base: SuggestedTransfer = { fromMemberId: 'riya', toMemberId: 'aman', amountMinor: 5_000, currency: 'INR' }
    expect(isSameTransfer(base, { ...base })).toBe(true)
    expect(isSameTransfer(base, { ...base, fromMemberId: 'karan' })).toBe(false)
    expect(isSameTransfer(base, { ...base, toMemberId: 'karan' })).toBe(false)
    expect(isSameTransfer(base, { ...base, amountMinor: 5_001 })).toBe(false)
    expect(isSameTransfer(base, { ...base, currency: 'USD' })).toBe(false)
  })
})

describe('lib/trips/settlements — settlement history (record & void)', () => {
  const baseLedger = () =>
    makeLedger({
      members: makeMembers(['aman', 'riya', 'karan']),
      expenses: [
        makeExpense({
          id: 'e1',
          amountMinor: 9_000,
          paidByMemberId: 'aman',
          participantIds: ['aman', 'riya', 'karan'],
        }),
      ],
    })

  it('records a suggested settlement and trims optional notes without mutating original settlements', () => {
    const ledger = baseLedger()
    const [firstSuggestion] = buildSettlementPlan(ledger)
    expect(firstSuggestion).toBeDefined()

    const result = recordSuggestedSettlement(ledger, firstSuggestion!, {
      id: 'set-1',
      now: '2026-04-12T12:00:00.000Z',
      date: '2026-04-12',
      notes: '  Paid via UPI  ',
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.settlement).toEqual({
      id: 'set-1',
      fromMemberId: firstSuggestion!.fromMemberId,
      toMemberId: firstSuggestion!.toMemberId,
      amountMinor: 3_000,
      currency: 'INR',
      date: '2026-04-12',
      status: 'recorded',
      notes: 'Paid via UPI',
      createdAt: '2026-04-12T12:00:00.000Z',
      updatedAt: '2026-04-12T12:00:00.000Z',
    })
    expect(result.settlements).toHaveLength(1)
    expect(ledger.settlements).toHaveLength(0)

    const updatedLedger = { ...ledger, settlements: result.settlements }
    const nextPlan = buildSettlementPlan(updatedLedger)
    expect(nextPlan).toHaveLength(1)
    expect(nextPlan.some((t) => isSameTransfer(t, firstSuggestion!))).toBe(false)
  })

  it('rejects recording a transfer that is no longer suggested (stale, altered amount, or already recorded)', () => {
    const ledger = baseLedger()
    const [firstSuggestion] = buildSettlementPlan(ledger)

    const wrongAmount = recordSuggestedSettlement(
      ledger,
      { ...firstSuggestion!, amountMinor: 2_999 },
      { id: 'set-wrong', now: '2026-04-12T12:00:00.000Z', date: '2026-04-12' },
    )
    expect(wrongAmount).toMatchObject({ ok: false, code: 'not-suggested' })

    const recorded = recordSuggestedSettlement(ledger, firstSuggestion!, {
      id: 'set-1',
      now: '2026-04-12T12:00:00.000Z',
      date: '2026-04-12',
    })
    expect(recorded.ok).toBe(true)
    if (!recorded.ok) return

    // Attempting to record the same transfer again with a new ID must be rejected as not-suggested
    const staleReplay = recordSuggestedSettlement(
      { ...ledger, settlements: recorded.settlements },
      firstSuggestion!,
      { id: 'set-2', now: '2026-04-12T12:05:00.000Z', date: '2026-04-12' },
    )
    expect(staleReplay).toMatchObject({ ok: false, code: 'not-suggested' })
  })

  it('rejects duplicate settlement IDs, invalid currencies, self-transfers, missing members, and invalid dates/timestamps', () => {
    const ledger = baseLedger()
    const [suggestion] = buildSettlementPlan(ledger)

    const withExistingId = {
      ...ledger,
      settlements: [makeSettlement({ id: 'existing-id', status: 'voided' })],
    }
    expect(
      recordSuggestedSettlement(withExistingId, suggestion!, {
        id: 'existing-id',
        now: '2026-04-12T12:00:00.000Z',
        date: '2026-04-12',
      }),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(
        ledger,
        { ...suggestion!, currency: 'USD' },
        { id: 's-fx', now: '2026-04-12T12:00:00.000Z', date: '2026-04-12' },
      ),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(
        ledger,
        { fromMemberId: 'aman', toMemberId: 'aman', amountMinor: 3_000, currency: 'INR' },
        { id: 's-self', now: '2026-04-12T12:00:00.000Z', date: '2026-04-12' },
      ),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(
        ledger,
        { ...suggestion!, fromMemberId: 'ghost' },
        { id: 's-ghost', now: '2026-04-12T12:00:00.000Z', date: '2026-04-12' },
      ),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(ledger, suggestion!, {
        id: 's-bad-date',
        now: '2026-04-12T12:00:00.000Z',
        date: '2026-02-30',
      }),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(ledger, suggestion!, {
        id: 's-bad-now',
        now: 'not-a-timestamp',
        date: '2026-04-12',
      }),
    ).toMatchObject({ ok: false, code: 'invalid' })

    expect(
      recordSuggestedSettlement(ledger, suggestion!, {
        id: '   ',
        now: '2026-04-12T12:00:00.000Z',
        date: '2026-04-12',
      }),
    ).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('voids a recorded settlement, rejects voiding twice or missing IDs, and restores original balances', () => {
    const ledger = baseLedger()
    const initialSummary = computeTripBalances(ledger)
    const initialPlan = buildSettlementPlan(ledger)
    const [firstSuggestion] = initialPlan

    const recorded = recordSuggestedSettlement(ledger, firstSuggestion!, {
      id: 'set-1',
      now: '2026-04-12T12:00:00.000Z',
      date: '2026-04-12',
    })
    expect(recorded.ok).toBe(true)
    if (!recorded.ok) return

    const afterRecordSummary = computeTripBalances({ ...ledger, settlements: recorded.settlements })
    expect(afterRecordSummary.totalSettledMinor).toBe(3_000)

    // Invalid timestamp rejected
    expect(voidSettlement(recorded.settlements, 'set-1', 'invalid-ts')).toMatchObject({
      ok: false,
      code: 'invalid',
    })
    // Missing ID rejected
    expect(voidSettlement(recorded.settlements, 'unknown-id', '2026-04-12T13:00:00.000Z')).toMatchObject({
      ok: false,
      code: 'not-found',
    })

    // Void recorded settlement
    const voided = voidSettlement(recorded.settlements, 'set-1', '2026-04-12T13:00:00.000Z')
    expect(voided.ok).toBe(true)
    if (!voided.ok) return

    expect(voided.settlement.status).toBe('voided')
    expect(voided.settlement.voidedAt).toBe('2026-04-12T13:00:00.000Z')
    expect(voided.settlement.updatedAt).toBe('2026-04-12T13:00:00.000Z')

    // Attempting to void an already-voided settlement fails
    expect(voidSettlement(voided.settlements, 'set-1', '2026-04-12T14:00:00.000Z')).toMatchObject({
      ok: false,
      code: 'already-voided',
    })

    // Voided settlement no longer reduces balances and restores the original settlement plan
    const afterVoidLedger = { ...ledger, settlements: voided.settlements }
    const afterVoidSummary = computeTripBalances(afterVoidLedger)
    expect(afterVoidSummary.totalSettledMinor).toBe(0)
    expect(afterVoidSummary.balances).toEqual(initialSummary.balances)
    expect(buildSettlementPlan(afterVoidLedger)).toEqual(initialPlan)
  })
})

describe('lib/trips/settlements — deterministic property invariants', () => {
  it('clears every generated zero-sum balance vector cleanly with no self-transfers or zero-value transfers', () => {
    const rng = createPrng(31415926)

    for (let trial = 0; trial < 120; trial += 1) {
      const memberCount = rng.nextInt(2, 12)
      const balances: NetBalance[] = []
      let runningSum = 0

      for (let i = 0; i < memberCount - 1; i += 1) {
        const netMinor = rng.nextInt(-500_000, 500_000)
        balances.push({ memberId: `m${i}`, netMinor })
        runningSum += netMinor
      }
      balances.push({ memberId: `m${memberCount - 1}`, netMinor: -runningSum })

      const plan = simplifyDebts(balances, 'INR')
      const repeatPlan = simplifyDebts(balances, 'INR')

      expect(repeatPlan).toEqual(plan)

      const nonZeroCount = balances.filter((b) => b.netMinor !== 0).length
      if (nonZeroCount === 0) {
        expect(plan).toEqual([])
      } else {
        expect(plan.length).toBeLessThanOrEqual(nonZeroCount - 1)
      }

      // Total net balance preserved (0 before and 0 after)
      const sumBefore = balances.reduce((acc, b) => acc + b.netMinor, 0)
      expect(sumBefore).toBe(0)
      assertPlanClearsBalances(balances, plan, 'INR')
    }
  })
})
