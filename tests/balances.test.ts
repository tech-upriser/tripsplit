import { describe, expect, it } from 'vitest'

import {
  balanceDirection,
  computeTripBalances,
  isIsoDate,
  isNonNegativeMinorAmount,
  isPositiveMinorAmount,
  validateExpense,
  validateSettlement,
  type LedgerInput,
} from '@/lib/trips/balances'
import { splitAmountEqually } from '@/lib/trips/expenses'
import type { TripExpense } from '@/lib/types/expense'
import type { TripSettlement } from '@/lib/types/settlement'
import {
  createPrng,
  makeExpense,
  makeLedger,
  makeMembers,
  makeSettlement,
  STANDARD_MEMBERS,
} from './fixtures/ledger-fixtures'

describe('lib/trips/balances — primitive guards & helpers', () => {
  it('validates positive and non-negative minor amounts strictly as safe integers', () => {
    expect(isPositiveMinorAmount(1)).toBe(true)
    expect(isPositiveMinorAmount(Number.MAX_SAFE_INTEGER)).toBe(true)
    expect(isPositiveMinorAmount(0)).toBe(false)
    expect(isPositiveMinorAmount(-1)).toBe(false)
    expect(isPositiveMinorAmount(1.5)).toBe(false)
    expect(isPositiveMinorAmount(Number.MAX_SAFE_INTEGER + 1)).toBe(false)
    expect(isPositiveMinorAmount(Number.NaN)).toBe(false)
    expect(isPositiveMinorAmount('100')).toBe(false)

    expect(isNonNegativeMinorAmount(0)).toBe(true)
    expect(isNonNegativeMinorAmount(1)).toBe(true)
    expect(isNonNegativeMinorAmount(-1)).toBe(false)
    expect(isNonNegativeMinorAmount(0.5)).toBe(false)
    expect(isNonNegativeMinorAmount(Number.MAX_SAFE_INTEGER + 1)).toBe(false)
  })

  it('validates ISO calendar dates including leap years and rejects nonexistent dates', () => {
    expect(isIsoDate('2026-04-10')).toBe(true)
    expect(isIsoDate('2024-02-29')).toBe(true) // leap year
    expect(isIsoDate('2000-02-29')).toBe(true) // century leap year

    expect(isIsoDate('2026-02-29')).toBe(false) // non-leap year
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-04-31')).toBe(false)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('2026-00-10')).toBe(false)
    expect(isIsoDate('2026-4-10')).toBe(false)
    expect(isIsoDate('10-04-2026')).toBe(false)
    expect(isIsoDate('2026-04-10T00:00:00Z')).toBe(false)
    expect(isIsoDate('')).toBe(false)
    expect(isIsoDate(null)).toBe(false)
  })

  it('classifies net balance direction accurately', () => {
    expect(balanceDirection(1)).toBe('owed')
    expect(balanceDirection(-1)).toBe('owes')
    expect(balanceDirection(0)).toBe('settled')
    expect(balanceDirection(-0)).toBe('settled')
  })
})

describe('lib/trips/balances — valid balance computations', () => {
  it('computes balances when a single payer shares an expense equally (including remainder)', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya', 'karan']),
      expenses: [
        makeExpense({
          id: 'e1',
          amountMinor: 10_000, // 100.00 split 3 ways -> 3334, 3333, 3333
          paidByMemberId: 'aman',
          participantIds: ['aman', 'riya', 'karan'],
        }),
      ],
    })

    const summary = computeTripBalances(ledger)

    expect(summary.reconciled).toBe(true)
    expect(summary.totalSpentMinor).toBe(10_000)
    expect(summary.includedExpenseCount).toBe(1)
    expect(summary.expenseIssues).toEqual([])
    expect(summary.settlementIssues).toEqual([])
    expect(summary.balances).toEqual([
      {
        memberId: 'aman',
        paidMinor: 10_000,
        shareMinor: 3_334,
        settlementsSentMinor: 0,
        settlementsReceivedMinor: 0,
        netBeforeSettlementsMinor: 6_666,
        netMinor: 6_666,
      },
      {
        memberId: 'riya',
        paidMinor: 0,
        shareMinor: 3_333,
        settlementsSentMinor: 0,
        settlementsReceivedMinor: 0,
        netBeforeSettlementsMinor: -3_333,
        netMinor: -3_333,
      },
      {
        memberId: 'karan',
        paidMinor: 0,
        shareMinor: 3_333,
        settlementsSentMinor: 0,
        settlementsReceivedMinor: 0,
        netBeforeSettlementsMinor: -3_333,
        netMinor: -3_333,
      },
    ])
  })

  it('computes net balances when different members pay different expenses', () => {
    const ledger = makeLedger({
      members: STANDARD_MEMBERS,
      expenses: [
        makeExpense({
          id: 'e1',
          title: 'Hotel',
          amountMinor: 40_000,
          paidByMemberId: 'aman',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
        makeExpense({
          id: 'e2',
          title: 'Cab',
          amountMinor: 12_000,
          paidByMemberId: 'riya',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
        makeExpense({
          id: 'e3',
          title: 'Lunch',
          amountMinor: 8_000,
          paidByMemberId: 'karan',
          participantIds: ['karan', 'neha'],
        }),
      ],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    expect(summary.totalSpentMinor).toBe(60_000)
    expect(summary.includedExpenseCount).toBe(3)

    const byId = Object.fromEntries(summary.balances.map((b) => [b.memberId, b]))
    // aman: paid 40000, share 10000 + 3000 = 13000 -> net +27000
    expect(byId['aman']?.netMinor).toBe(27_000)
    // riya: paid 12000, share 10000 + 3000 = 13000 -> net -1000
    expect(byId['riya']?.netMinor).toBe(-1_000)
    // karan: paid 8000, share 10000 + 3000 + 4000 = 17000 -> net -9000
    expect(byId['karan']?.netMinor).toBe(-9_000)
    // neha: paid 0, share 10000 + 3000 + 4000 = 17000 -> net -17000
    expect(byId['neha']?.netMinor).toBe(-17_000)
    expect(summary.balances.reduce((acc, b) => acc + b.netMinor, 0)).toBe(0)
  })

  it('produces zero balances when everyone contributes equally to their own shares', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya']),
      expenses: [
        makeExpense({ id: 'e1', amountMinor: 5_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] }),
        makeExpense({ id: 'e2', amountMinor: 5_000, paidByMemberId: 'riya', participantIds: ['aman', 'riya'] }),
      ],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    expect(summary.totalSpentMinor).toBe(10_000)
    expect(summary.balances.every((b) => b.netMinor === 0 && b.paidMinor === b.shareMinor)).toBe(true)
  })

  it('handles exact-amount splits including participants with a zero share', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya', 'karan']),
      expenses: [
        makeExpense({
          id: 'e1',
          amountMinor: 15_000,
          paidByMemberId: 'aman',
          splitType: 'exact',
          splits: [
            { memberId: 'aman', amountMinor: 5_000 },
            { memberId: 'riya', amountMinor: 10_000 },
            { memberId: 'karan', amountMinor: 0 },
          ],
        }),
      ],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    const byId = Object.fromEntries(summary.balances.map((b) => [b.memberId, b]))
    expect(byId['aman']?.netMinor).toBe(10_000)
    expect(byId['riya']?.netMinor).toBe(-10_000)
    expect(byId['karan']?.netMinor).toBe(0)
  })

  it('handles one person paying for an expense they do not consume', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya', 'karan']),
      expenses: [
        makeExpense({
          id: 'e1',
          amountMinor: 9_000,
          paidByMemberId: 'aman',
          participantIds: ['riya', 'karan'],
        }),
      ],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    const byId = Object.fromEntries(summary.balances.map((b) => [b.memberId, b]))
    expect(byId['aman']).toMatchObject({ paidMinor: 9_000, shareMinor: 0, netMinor: 9_000 })
    expect(byId['riya']).toMatchObject({ paidMinor: 0, shareMinor: 4_500, netMinor: -4_500 })
    expect(byId['karan']).toMatchObject({ paidMinor: 0, shareMinor: 4_500, netMinor: -4_500 })
  })

  it('deduplicates repeated member entries in ledger.members without distorting balances', () => {
    const ledger = makeLedger({
      members: [{ id: 'aman' }, { id: 'aman' }, { id: 'riya' }],
      expenses: [makeExpense({ id: 'e1', amountMinor: 2_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    expect(summary.balances).toHaveLength(2)
    expect(summary.balances.find((b) => b.memberId === 'aman')?.netMinor).toBe(1_000)
    expect(summary.balances.find((b) => b.memberId === 'riya')?.netMinor).toBe(-1_000)
  })

  it('returns reconciled zero balances for an empty ledger', () => {
    const summary = computeTripBalances(makeLedger({ expenses: [], settlements: [] }))
    expect(summary.reconciled).toBe(true)
    expect(summary.totalSpentMinor).toBe(0)
    expect(summary.includedExpenseCount).toBe(0)
    expect(summary.totalSettledMinor).toBe(0)
    expect(summary.balances.every((b) => b.netMinor === 0)).toBe(true)
  })
})

describe('lib/trips/balances — invalid expense validation & exclusion', () => {
  const memberSet = new Set(['aman', 'riya', 'karan'])

  it('flags missing payer and excludes expense from balances', () => {
    const bad = makeExpense({ id: 'bad-payer', paidByMemberId: 'ghost', participantIds: ['aman', 'riya'] })
    expect(validateExpense(bad, memberSet, 'INR').map((i) => i.code)).toContain('missing-payer')

    const summary = computeTripBalances(makeLedger({ members: makeMembers(['aman', 'riya']), expenses: [bad] }))
    expect(summary.reconciled).toBe(false)
    expect(summary.includedExpenseCount).toBe(0)
    expect(summary.totalSpentMinor).toBe(0)
    expect(summary.expenseIssues[0]?.code).toBe('missing-payer')
  })

  it('flags missing participant', () => {
    const bad = makeExpense({
      id: 'bad-part',
      amountMinor: 2_000,
      paidByMemberId: 'aman',
      splits: [
        { memberId: 'aman', amountMinor: 1_000 },
        { memberId: 'departed', amountMinor: 1_000 },
      ],
    })
    expect(validateExpense(bad, memberSet, 'INR').map((i) => i.code)).toContain('missing-participant')
  })

  it('flags duplicate participant', () => {
    const bad = makeExpense({
      id: 'dup-part',
      amountMinor: 2_000,
      paidByMemberId: 'aman',
      splits: [
        { memberId: 'aman', amountMinor: 1_000 },
        { memberId: 'aman', amountMinor: 1_000 },
      ],
    })
    expect(validateExpense(bad, memberSet, 'INR').map((i) => i.code)).toContain('duplicate-participant')
  })

  it('flags negative, non-integer, and unsafe shares', () => {
    const negShare = makeExpense({
      id: 'neg-share',
      amountMinor: 1_000,
      splits: [
        { memberId: 'aman', amountMinor: 1_200 },
        { memberId: 'riya', amountMinor: -200 },
      ],
    })
    expect(validateExpense(negShare, memberSet, 'INR').map((i) => i.code)).toContain('invalid-share')

    const floatShare = makeExpense({
      id: 'float-share',
      amountMinor: 1_000,
      splits: [
        { memberId: 'aman', amountMinor: 500.5 },
        { memberId: 'riya', amountMinor: 499.5 },
      ],
    })
    expect(validateExpense(floatShare, memberSet, 'INR').map((i) => i.code)).toContain('invalid-share')

    const overflowShares = makeExpense({
      id: 'overflow-shares',
      amountMinor: Number.MAX_SAFE_INTEGER,
      splits: [
        { memberId: 'aman', amountMinor: Number.MAX_SAFE_INTEGER },
        { memberId: 'riya', amountMinor: 10 },
      ],
    })
    expect(validateExpense(overflowShares, memberSet, 'INR').map((i) => i.code)).toContain('invalid-share')
  })

  it('flags currency mismatch', () => {
    const bad = makeExpense({ id: 'fx', currency: 'USD', participantIds: ['aman', 'riya'] })
    expect(validateExpense(bad, memberSet, 'INR').map((i) => i.code)).toContain('currency-mismatch')
  })

  it('flags incorrect split totals (under and over)', () => {
    const under = makeExpense({
      id: 'under',
      amountMinor: 1_000,
      splits: [
        { memberId: 'aman', amountMinor: 400 },
        { memberId: 'riya', amountMinor: 500 },
      ],
    })
    const over = makeExpense({
      id: 'over',
      amountMinor: 1_000,
      splits: [
        { memberId: 'aman', amountMinor: 600 },
        { memberId: 'riya', amountMinor: 500 },
      ],
    })
    expect(validateExpense(under, memberSet, 'INR').map((i) => i.code)).toContain('split-mismatch')
    expect(validateExpense(over, memberSet, 'INR').map((i) => i.code)).toContain('split-mismatch')
  })

  it('flags invalid expense dates, amounts, titles, and empty participants', () => {
    expect(validateExpense(makeExpense({ date: '2026-02-30' }), memberSet, 'INR').map((i) => i.code)).toContain(
      'invalid-date',
    )
    expect(validateExpense(makeExpense({ date: 'not-a-date' }), memberSet, 'INR').map((i) => i.code)).toContain(
      'invalid-date',
    )
    expect(validateExpense(makeExpense({ amountMinor: 0 }), memberSet, 'INR').map((i) => i.code)).toContain(
      'invalid-amount',
    )
    expect(validateExpense(makeExpense({ amountMinor: -500 }), memberSet, 'INR').map((i) => i.code)).toContain(
      'invalid-amount',
    )
    expect(validateExpense(makeExpense({ title: '   ' }), memberSet, 'INR')).toEqual([
      expect.objectContaining({ code: 'invalid-title', title: 'Untitled expense' }),
    ])
    expect(validateExpense(makeExpense({ splits: [] }), memberSet, 'INR').map((i) => i.code)).toContain(
      'no-participants',
    )
  })

  it('excludes invalid expenses while still accurately computing balances for valid expenses', () => {
    const valid = makeExpense({ id: 'valid-1', amountMinor: 4_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })
    const invalid = makeExpense({ id: 'bad-1', amountMinor: 9_000, currency: 'USD', paidByMemberId: 'riya', participantIds: ['aman', 'riya'] })

    const summary = computeTripBalances(
      makeLedger({
        members: makeMembers(['aman', 'riya']),
        expenses: [valid, invalid],
      }),
    )

    expect(summary.reconciled).toBe(false)
    expect(summary.includedExpenseCount).toBe(1)
    expect(summary.totalSpentMinor).toBe(4_000)
    expect(summary.expenseIssues).toHaveLength(1)
    expect(summary.expenseIssues[0]?.expenseId).toBe('bad-1')
    expect(summary.balances.find((b) => b.memberId === 'aman')?.netMinor).toBe(2_000)
    expect(summary.balances.find((b) => b.memberId === 'riya')?.netMinor).toBe(-2_000)
  })
})

describe('lib/trips/balances — settlements & reconciliation', () => {
  const memberSet = new Set(['aman', 'riya'])

  it('applies recorded settlements to net balances while preserving netBeforeSettlementsMinor', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya']),
      expenses: [makeExpense({ id: 'e1', amountMinor: 10_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })],
      settlements: [makeSettlement({ id: 's1', fromMemberId: 'riya', toMemberId: 'aman', amountMinor: 3_000 })],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    expect(summary.totalSettledMinor).toBe(3_000)

    const aman = summary.balances.find((b) => b.memberId === 'aman')!
    const riya = summary.balances.find((b) => b.memberId === 'riya')!

    expect(aman).toMatchObject({
      paidMinor: 10_000,
      shareMinor: 5_000,
      settlementsSentMinor: 0,
      settlementsReceivedMinor: 3_000,
      netBeforeSettlementsMinor: 5_000,
      netMinor: 2_000,
    })
    expect(riya).toMatchObject({
      paidMinor: 0,
      shareMinor: 5_000,
      settlementsSentMinor: 3_000,
      settlementsReceivedMinor: 0,
      netBeforeSettlementsMinor: -5_000,
      netMinor: -2_000,
    })
  })

  it('ignores voided settlements so they do not affect balances or totalSettledMinor', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya']),
      expenses: [makeExpense({ id: 'e1', amountMinor: 10_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })],
      settlements: [
        makeSettlement({
          id: 's1',
          fromMemberId: 'riya',
          toMemberId: 'aman',
          amountMinor: 5_000,
          status: 'voided',
          voidedAt: '2026-04-11T10:00:00.000Z',
        }),
      ],
    })

    const summary = computeTripBalances(ledger)
    expect(summary.reconciled).toBe(true)
    expect(summary.totalSettledMinor).toBe(0)
    expect(summary.balances.find((b) => b.memberId === 'aman')?.netMinor).toBe(5_000)
    expect(summary.balances.find((b) => b.memberId === 'riya')?.netMinor).toBe(-5_000)
  })

  it('validates and excludes invalid recorded settlements', () => {
    const invalidSettlements: TripSettlement[] = [
      makeSettlement({ id: 's-amt', amountMinor: 0 }),
      makeSettlement({ id: 's-fx', currency: 'USD' }),
      makeSettlement({ id: 's-member', fromMemberId: 'ghost' }),
      makeSettlement({ id: 's-self', fromMemberId: 'aman', toMemberId: 'aman' }),
      makeSettlement({ id: 's-date', date: '2026-02-30' }),
      makeSettlement({ id: 's-status', status: 'pending' as unknown as 'recorded' }),
    ]

    expect(validateSettlement(invalidSettlements[0]!, memberSet, 'INR')[0]?.code).toBe('invalid-amount')
    expect(validateSettlement(invalidSettlements[1]!, memberSet, 'INR')[0]?.code).toBe('currency-mismatch')
    expect(validateSettlement(invalidSettlements[2]!, memberSet, 'INR')[0]?.code).toBe('missing-member')
    expect(validateSettlement(invalidSettlements[3]!, memberSet, 'INR')[0]?.code).toBe('self-transfer')
    expect(validateSettlement(invalidSettlements[4]!, memberSet, 'INR')[0]?.code).toBe('invalid-date')
    expect(validateSettlement(invalidSettlements[5]!, memberSet, 'INR')[0]?.code).toBe('invalid-status')

    const summary = computeTripBalances(
      makeLedger({
        members: makeMembers(['aman', 'riya']),
        expenses: [makeExpense({ id: 'e1', amountMinor: 4_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })],
        settlements: invalidSettlements,
      }),
    )

    expect(summary.reconciled).toBe(false)
    expect(summary.totalSettledMinor).toBe(0)
    expect(summary.settlementIssues.length).toBeGreaterThanOrEqual(invalidSettlements.length)
  })

  it('throws RangeError when cumulative valid expenses overflow Number.MAX_SAFE_INTEGER', () => {
    const huge = makeExpense({
      id: 'huge-1',
      amountMinor: Number.MAX_SAFE_INTEGER,
      paidByMemberId: 'aman',
      splits: [{ memberId: 'aman', amountMinor: Number.MAX_SAFE_INTEGER }],
    })
    const extra = makeExpense({
      id: 'huge-2',
      amountMinor: 1,
      paidByMemberId: 'aman',
      splits: [{ memberId: 'aman', amountMinor: 1 }],
    })

    expect(() =>
      computeTripBalances(
        makeLedger({
          members: makeMembers(['aman', 'riya']),
          expenses: [huge, extra],
        }),
      ),
    ).toThrow(RangeError)
  })

  it('BUG-4 REGRESSION: flags duplicate settlement IDs instead of double-counting them (see EXPENSE_ENGINE_AUDIT.md)', () => {
    const duplicate = makeSettlement({
      id: 'dup-settlement-1',
      fromMemberId: 'riya',
      toMemberId: 'aman',
      amountMinor: 5_000,
    })

    const summary = computeTripBalances(
      makeLedger({
        members: makeMembers(['aman', 'riya']),
        expenses: [makeExpense({ id: 'e1', amountMinor: 10_000, paidByMemberId: 'aman', participantIds: ['aman', 'riya'] })],
        settlements: [duplicate, { ...duplicate }],
      }),
    )

    expect(
      summary.reconciled,
      'A ledger containing duplicate settlement IDs must not silently double-count both entries and report reconciled=true',
    ).toBe(false)
    expect(
      summary.totalSettledMinor,
      'Duplicate settlement IDs must not double-count totalSettledMinor',
    ).toBe(5_000)
    expect(summary.settlementIssues.map((issue) => issue.code)).toContain('duplicate-settlement')
  })
})

describe('lib/trips/balances — deterministic property invariants', () => {
  it('maintains zero-sum reconciliation, exact conservation, and determinism across 60 generated ledgers', () => {
    const rng = createPrng(424242)
    const categories = ['stay', 'food', 'transport', 'activities', 'shopping', 'other'] as const

    for (let trial = 0; trial < 60; trial += 1) {
      const memberCount = rng.nextInt(2, 8)
      const members = makeMembers(Array.from({ length: memberCount }, (_, idx) => `u${idx}`))
      const memberIds = members.map((m) => m.id)
      const expenseCount = rng.nextInt(1, 20)
      const expenses: TripExpense[] = []

      for (let i = 0; i < expenseCount; i += 1) {
        const amountMinor = rng.nextInt(1, 250_000)
        const payer = rng.pick(memberIds)
        const participants = rng.sampleSubset(memberIds, 1)
        const splits = splitAmountEqually(amountMinor, participants)
        expenses.push(
          makeExpense({
            id: `exp-${trial}-${i}`,
            title: `Expense ${i}`,
            amountMinor,
            currency: 'INR',
            category: rng.pick(categories),
            paidByMemberId: payer,
            date: `2026-04-${String(rng.nextInt(1, 28)).padStart(2, '0')}`,
            splits,
          }),
        )
      }

      const ledger: LedgerInput = { currency: 'INR', members, expenses, settlements: [] }
      const first = computeTripBalances(ledger)
      const second = computeTripBalances(ledger)

      // Deterministic recalculation
      expect(second).toEqual(first)
      expect(first.reconciled).toBe(true)
      expect(first.includedExpenseCount).toBe(expenseCount)

      // Conservation & zero-sum equations
      const sumPaid = first.balances.reduce((acc, b) => acc + b.paidMinor, 0)
      const sumShare = first.balances.reduce((acc, b) => acc + b.shareMinor, 0)
      const sumNetBefore = first.balances.reduce((acc, b) => acc + b.netBeforeSettlementsMinor, 0)
      const sumNet = first.balances.reduce((acc, b) => acc + b.netMinor, 0)

      expect(sumPaid).toBe(first.totalSpentMinor)
      expect(sumShare).toBe(first.totalSpentMinor)
      expect(sumNetBefore).toBe(0)
      expect(sumNet).toBe(0)

      for (const b of first.balances) {
        expect(b.netBeforeSettlementsMinor).toBe(b.paidMinor - b.shareMinor)
        expect(b.netMinor).toBe(b.netBeforeSettlementsMinor + b.settlementsSentMinor - b.settlementsReceivedMinor)
      }

      // Injecting an invalid expense must NEVER alter valid balances and must flip reconciled -> false
      const corruptedLedger: LedgerInput = {
        ...ledger,
        expenses: [
          ...expenses,
          makeExpense({
            id: `invalid-${trial}`,
            amountMinor: 50_000,
            currency: 'USD',
            paidByMemberId: memberIds[0]!,
            participantIds: memberIds,
          }),
        ],
      }
      const corrupted = computeTripBalances(corruptedLedger)
      expect(corrupted.reconciled).toBe(false)
      expect(corrupted.balances).toEqual(first.balances)
      expect(corrupted.totalSpentMinor).toBe(first.totalSpentMinor)
      expect(corrupted.includedExpenseCount).toBe(first.includedExpenseCount)
    }
  })
})
