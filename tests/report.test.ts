import { describe, expect, it } from 'vitest'

import { computeTripBalances, type LedgerInput } from '@/lib/trips/balances'
import { splitAmountEqually } from '@/lib/trips/expenses'
import { buildTripReport } from '@/lib/trips/report'
import { buildSettlementPlan, recordSuggestedSettlement, voidSettlement } from '@/lib/trips/settlements'
import type { TripExpense } from '@/lib/types/expense'
import {
  applyTransfersToBalances,
  createPrng,
  makeExpense,
  makeLedger,
  makeMembers,
  STANDARD_MEMBERS,
} from './fixtures/ledger-fixtures'

describe('lib/trips/report — buildTripReport', () => {
  it('computes total trip expenditure, category totals, daily totals, and settlement plan consistently', () => {
    const ledger = makeLedger({
      members: STANDARD_MEMBERS,
      expenses: [
        makeExpense({
          id: 'e1',
          title: 'Jaipur haveli',
          amountMinor: 24_000,
          category: 'stay',
          paidByMemberId: 'aman',
          date: '2026-04-12',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
        makeExpense({
          id: 'e2',
          title: 'Train tickets',
          amountMinor: 12_000,
          category: 'transport',
          paidByMemberId: 'riya',
          date: '2026-04-10',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
        makeExpense({
          id: 'e3',
          title: 'Dinner',
          amountMinor: 8_000,
          category: 'food',
          paidByMemberId: 'karan',
          date: '2026-04-10',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
        makeExpense({
          id: 'e4',
          title: 'Breakfast',
          amountMinor: 4_000,
          category: 'food',
          paidByMemberId: 'neha',
          date: '2026-04-12',
          participantIds: ['aman', 'riya', 'karan', 'neha'],
        }),
      ],
    })

    const report = buildTripReport(ledger)

    // Total expenditure matches balance summary
    expect(report.summary.reconciled).toBe(true)
    expect(report.summary.totalSpentMinor).toBe(48_000)
    expect(report.summary.includedExpenseCount).toBe(4)

    // Categories: largest amount first, alphabetical tie-break ('food' before 'transport' at 12_000)
    expect(report.categories).toEqual([
      { category: 'stay', amountMinor: 24_000, count: 1 },
      { category: 'food', amountMinor: 12_000, count: 2 },
      { category: 'transport', amountMinor: 12_000, count: 1 },
    ])

    // Days: oldest date first, zero-spend days omitted
    expect(report.days).toEqual([
      { date: '2026-04-10', amountMinor: 20_000, count: 2 },
      { date: '2026-04-12', amountMinor: 28_000, count: 2 },
    ])

    // Totals match summary identically
    expect(report.categories.reduce((acc, c) => acc + c.amountMinor, 0)).toBe(report.summary.totalSpentMinor)
    expect(report.categories.reduce((acc, c) => acc + c.count, 0)).toBe(report.summary.includedExpenseCount)
    expect(report.days.reduce((acc, d) => acc + d.amountMinor, 0)).toBe(report.summary.totalSpentMinor)
    expect(report.days.reduce((acc, d) => acc + d.count, 0)).toBe(report.summary.includedExpenseCount)

    // Settlement plan matches buildSettlementPlan and clears all balances to 0
    expect(report.plan).toEqual(buildSettlementPlan(ledger))
    const remaining = applyTransfersToBalances(report.summary.balances, report.plan)
    expect([...remaining.values()].every((net) => net === 0)).toBe(true)
  })

  it('excludes invalid expenses from summary, categories, and daily totals, and disables settlement plan', () => {
    const valid = makeExpense({
      id: 'v1',
      title: 'Valid lunch',
      amountMinor: 6_000,
      category: 'food',
      paidByMemberId: 'aman',
      date: '2026-04-11',
      participantIds: ['aman', 'riya'],
    })
    const invalidCurrency = makeExpense({
      id: 'bad-fx',
      title: 'USD hotel',
      amountMinor: 50_000,
      category: 'stay',
      currency: 'USD',
      paidByMemberId: 'riya',
      date: '2026-04-12',
      participantIds: ['aman', 'riya'],
    })
    const invalidDate = makeExpense({
      id: 'bad-date',
      title: 'Ghost date cab',
      amountMinor: 4_000,
      category: 'transport',
      paidByMemberId: 'aman',
      date: '2026-02-30',
      participantIds: ['aman', 'riya'],
    })

    const report = buildTripReport(
      makeLedger({
        members: makeMembers(['aman', 'riya']),
        expenses: [valid, invalidCurrency, invalidDate],
      }),
    )

    expect(report.summary.reconciled).toBe(false)
    expect(report.summary.totalSpentMinor).toBe(6_000)
    expect(report.summary.includedExpenseCount).toBe(1)
    expect(report.summary.expenseIssues).toHaveLength(2)
    expect(report.categories).toEqual([{ category: 'food', amountMinor: 6_000, count: 1 }])
    expect(report.days).toEqual([{ date: '2026-04-11', amountMinor: 6_000, count: 1 }])
    expect(report.plan).toEqual([])
  })

  it('produces clean empty-trip reports with or without members', () => {
    const emptyWithMembers = buildTripReport(makeLedger({ members: STANDARD_MEMBERS, expenses: [], settlements: [] }))
    expect(emptyWithMembers.summary.reconciled).toBe(true)
    expect(emptyWithMembers.summary.totalSpentMinor).toBe(0)
    expect(emptyWithMembers.summary.includedExpenseCount).toBe(0)
    expect(emptyWithMembers.categories).toEqual([])
    expect(emptyWithMembers.days).toEqual([])
    expect(emptyWithMembers.plan).toEqual([])

    const emptyNoMembers = buildTripReport(makeLedger({ members: [], expenses: [], settlements: [] }))
    expect(emptyNoMembers.summary.reconciled).toBe(true)
    expect(emptyNoMembers.summary.balances).toEqual([])
    expect(emptyNoMembers.categories).toEqual([])
    expect(emptyNoMembers.days).toEqual([])
    expect(emptyNoMembers.plan).toEqual([])
  })

  it('updates report settlement plan after recording and voiding a settlement while keeping spend totals unchanged', () => {
    const ledger = makeLedger({
      members: makeMembers(['aman', 'riya']),
      expenses: [
        makeExpense({
          id: 'e1',
          amountMinor: 10_000,
          category: 'activities',
          paidByMemberId: 'aman',
          date: '2026-04-15',
          participantIds: ['aman', 'riya'],
        }),
      ],
    })

    const before = buildTripReport(ledger)
    expect(before.plan).toEqual([{ fromMemberId: 'riya', toMemberId: 'aman', amountMinor: 5_000, currency: 'INR' }])

    const recorded = recordSuggestedSettlement(ledger, before.plan[0]!, {
      id: 'set-1',
      now: '2026-04-16T09:00:00.000Z',
      date: '2026-04-16',
    })
    expect(recorded.ok).toBe(true)
    if (!recorded.ok) return

    const afterRecord = buildTripReport({ ...ledger, settlements: recorded.settlements })
    expect(afterRecord.plan).toEqual([])
    expect(afterRecord.summary.totalSpentMinor).toBe(10_000)
    expect(afterRecord.categories).toEqual(before.categories)
    expect(afterRecord.days).toEqual(before.days)

    const voided = voidSettlement(recorded.settlements, 'set-1', '2026-04-16T10:00:00.000Z')
    expect(voided.ok).toBe(true)
    if (!voided.ok) return

    const afterVoid = buildTripReport({ ...ledger, settlements: voided.settlements })
    expect(afterVoid.plan).toEqual(before.plan)
    expect(afterVoid.summary.totalSpentMinor).toBe(10_000)
  })
})

describe('lib/trips/report — deterministic property invariants', () => {
  it('maintains exact report/balance parity, ordering, and determinism across 50 generated trips', () => {
    const rng = createPrng(777888)
    const categories = ['stay', 'food', 'transport', 'activities', 'shopping', 'other'] as const

    for (let trial = 0; trial < 50; trial += 1) {
      const members = makeMembers(Array.from({ length: rng.nextInt(2, 7) }, (_, i) => `m${i}`))
      const memberIds = members.map((m) => m.id)
      const expenses: TripExpense[] = []
      const count = rng.nextInt(0, 18)

      for (let i = 0; i < count; i += 1) {
        const amountMinor = rng.nextInt(1, 300_000)
        const participants = rng.sampleSubset(memberIds, 1)
        expenses.push(
          makeExpense({
            id: `e-${trial}-${i}`,
            title: `Item ${i}`,
            amountMinor,
            currency: 'INR',
            category: rng.pick(categories),
            paidByMemberId: rng.pick(memberIds),
            date: `2026-05-${String(rng.nextInt(1, 28)).padStart(2, '0')}`,
            splits: splitAmountEqually(amountMinor, participants),
          }),
        )
      }

      const ledger: LedgerInput = { currency: 'INR', members, expenses, settlements: [] }
      const report = buildTripReport(ledger)
      const repeatReport = buildTripReport(ledger)

      expect(repeatReport).toEqual(report)
      expect(report.summary).toEqual(computeTripBalances(ledger))

      const categorySum = report.categories.reduce((acc, c) => acc + c.amountMinor, 0)
      const categoryCount = report.categories.reduce((acc, c) => acc + c.count, 0)
      const daySum = report.days.reduce((acc, d) => acc + d.amountMinor, 0)
      const dayCount = report.days.reduce((acc, d) => acc + d.count, 0)

      expect(categorySum).toBe(report.summary.totalSpentMinor)
      expect(daySum).toBe(report.summary.totalSpentMinor)
      expect(categoryCount).toBe(report.summary.includedExpenseCount)
      expect(dayCount).toBe(report.summary.includedExpenseCount)

      // Categories sorted descending by amountMinor, ascending by category name on ties
      for (let i = 1; i < report.categories.length; i += 1) {
        const prev = report.categories[i - 1]!
        const curr = report.categories[i]!
        expect(
          prev.amountMinor > curr.amountMinor ||
            (prev.amountMinor === curr.amountMinor && prev.category.localeCompare(curr.category) <= 0),
        ).toBe(true)
      }

      // Days strictly ascending chronologically
      for (let i = 1; i < report.days.length; i += 1) {
        expect(report.days[i - 1]!.date.localeCompare(report.days[i]!.date)).toBeLessThan(0)
      }

      // Plan clears balances exactly
      const after = applyTransfersToBalances(report.summary.balances, report.plan)
      for (const net of after.values()) {
        expect(net).toBe(0)
      }
    }
  })
})
