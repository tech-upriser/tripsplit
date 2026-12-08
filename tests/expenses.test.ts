import { describe, expect, it } from 'vitest'

import {
  currencyFractionDigits,
  exactSplitsMatchTotal,
  formatMinorAmount,
  formatMinorAmountForInput,
  isExpenseVersionCurrent,
  parseAmountToMinor,
  parseAmountToMinorAllowZero,
  splitAmountEqually,
  sumExpenseSplits,
} from '@/lib/trips/expenses'
import type { TripExpenseSplit } from '@/lib/types/expense'
import { createPrng } from './fixtures/ledger-fixtures'

describe('lib/trips/expenses — currency precision & parsing', () => {
  describe('currencyFractionDigits', () => {
    it('returns currency-specific minor unit precision for INR, USD, JPY, EUR, and KWD', () => {
      expect(currencyFractionDigits('INR')).toBe(2)
      expect(currencyFractionDigits('USD')).toBe(2)
      expect(currencyFractionDigits('EUR')).toBe(2)
      expect(currencyFractionDigits('JPY')).toBe(0)
      expect(currencyFractionDigits('KWD')).toBe(3)
    })

    it('falls back to 2 decimal places when currency code is invalid', () => {
      expect(currencyFractionDigits('NOT_A_CURRENCY')).toBe(2)
      expect(currencyFractionDigits('')).toBe(2)
    })
  })

  describe('parseAmountToMinor & parseAmountToMinorAllowZero', () => {
    it('parses valid INR amounts without floating-point drift', () => {
      expect(parseAmountToMinor('1', 'INR')).toBe(100)
      expect(parseAmountToMinor('125.5', 'INR')).toBe(12_550)
      expect(parseAmountToMinor('125.50', 'INR')).toBe(12_550)
      expect(parseAmountToMinor('0.01', 'INR')).toBe(1)
      expect(parseAmountToMinor('1,23,456.78', 'INR')).toBe(12_345_678)
      expect(parseAmountToMinor('  450.25  ', 'INR')).toBe(45_025)
      // Classic IEEE-754 traps where Number(v) * 100 produces fractional drift
      expect(parseAmountToMinor('19.99', 'INR')).toBe(1_999)
      expect(parseAmountToMinor('113.80', 'INR')).toBe(11_380)
      expect(parseAmountToMinor('268.35', 'INR')).toBe(26_835)
    })

    it('parses valid USD amounts into exact cents', () => {
      expect(parseAmountToMinor('0.10', 'USD')).toBe(10)
      expect(parseAmountToMinor('0.2', 'USD')).toBe(20)
      expect(parseAmountToMinor('1,234.56', 'USD')).toBe(123_456)
      expect(parseAmountToMinor('999999.99', 'USD')).toBe(99_999_999)
    })

    it('parses valid JPY zero-decimal amounts into exact yen', () => {
      expect(parseAmountToMinor('1', 'JPY')).toBe(1)
      expect(parseAmountToMinor('1500', 'JPY')).toBe(1_500)
      expect(parseAmountToMinor('1,250,000', 'JPY')).toBe(1_250_000)
    })

    it('parses 3-decimal currencies such as KWD into exact fils', () => {
      expect(parseAmountToMinor('1', 'KWD')).toBe(1_000)
      expect(parseAmountToMinor('1.5', 'KWD')).toBe(1_500)
      expect(parseAmountToMinor('1.25', 'KWD')).toBe(1_250)
      expect(parseAmountToMinor('1.255', 'KWD')).toBe(1_255)
    })

    it('rejects excess decimal places for each currency precision', () => {
      expect(parseAmountToMinor('10.123', 'INR')).toBeNull()
      expect(parseAmountToMinor('10.000', 'USD')).toBeNull()
      expect(parseAmountToMinor('100.0', 'JPY')).toBeNull()
      expect(parseAmountToMinor('100.5', 'JPY')).toBeNull()
      expect(parseAmountToMinor('1.2345', 'KWD')).toBeNull()
      expect(parseAmountToMinorAllowZero('0.001', 'INR')).toBeNull()
      expect(parseAmountToMinorAllowZero('0.0', 'JPY')).toBeNull()
    })

    it('handles zero values strictly according to function contract', () => {
      expect(parseAmountToMinor('0', 'INR')).toBeNull()
      expect(parseAmountToMinor('0.0', 'INR')).toBeNull()
      expect(parseAmountToMinor('0.00', 'USD')).toBeNull()
      expect(parseAmountToMinor('0', 'JPY')).toBeNull()

      expect(parseAmountToMinorAllowZero('0', 'INR')).toBe(0)
      expect(parseAmountToMinorAllowZero('0.0', 'INR')).toBe(0)
      expect(parseAmountToMinorAllowZero('0.00', 'USD')).toBe(0)
      expect(parseAmountToMinorAllowZero('0', 'JPY')).toBe(0)
      expect(parseAmountToMinorAllowZero('0.000', 'KWD')).toBe(0)
    })

    it('rejects negative values', () => {
      for (const value of ['-1', '-0.01', '-0', '-100.50', '-500']) {
        expect(parseAmountToMinor(value, 'INR')).toBeNull()
        expect(parseAmountToMinorAllowZero(value, 'INR')).toBeNull()
        expect(parseAmountToMinor(value, 'JPY')).toBeNull()
      }
    })

    it('rejects invalid numeric strings', () => {
      const invalidInputs = [
        '',
        '   ',
        'abc',
        '12abc',
        '$100',
        '₹500',
        '+100',
        '.50',
        '10.',
        '10.2.3',
        '1e3',
        '1E+2',
        'NaN',
        'Infinity',
        '10 00',
        ',100',
        '1,,000',
        '12,34',
        '100,00,000',
      ]
      for (const value of invalidInputs) {
        expect(parseAmountToMinor(value, 'USD'), `Expected "${value}" to be rejected`).toBeNull()
        expect(parseAmountToMinorAllowZero(value, 'USD'), `Expected "${value}" to be rejected`).toBeNull()
      }
    })

    it('accepts maximum safe integer minor units and rejects unsafe integers', () => {
      // Number.MAX_SAFE_INTEGER === 9007199254740991
      expect(parseAmountToMinor('90071992547409.91', 'INR')).toBe(Number.MAX_SAFE_INTEGER)
      expect(parseAmountToMinor('90071992547409.92', 'INR')).toBeNull()
      expect(parseAmountToMinor('90071992547409.91', 'USD')).toBe(Number.MAX_SAFE_INTEGER)
      expect(parseAmountToMinor('90071992547409.92', 'USD')).toBeNull()

      expect(parseAmountToMinor('9007199254740991', 'JPY')).toBe(Number.MAX_SAFE_INTEGER)
      expect(parseAmountToMinor('9007199254740992', 'JPY')).toBeNull()
      expect(parseAmountToMinor('9007199254740993', 'JPY')).toBeNull()

      expect(parseAmountToMinor('9007199254740.991', 'KWD')).toBe(Number.MAX_SAFE_INTEGER)
      expect(parseAmountToMinor('9007199254740.992', 'KWD')).toBeNull()

      expect(parseAmountToMinor('99999999999999999999999', 'INR')).toBeNull()
    })
  })

  describe('formatMinorAmount & formatMinorAmountForInput', () => {
    it('formats minor units using currency-specific precision', () => {
      expect(formatMinorAmount(0, 'INR')).toBe('₹0.00')
      expect(formatMinorAmount(5, 'INR')).toBe('₹0.05')
      expect(formatMinorAmount(123_456, 'INR')).toBe('₹1,234.56')
      expect(formatMinorAmount(10_000_000, 'INR')).toBe('₹1,00,000.00')

      expect(formatMinorAmount(0, 'USD')).toBe('$0.00')
      expect(formatMinorAmount(123_456, 'USD')).toBe('$1,234.56')

      expect(formatMinorAmount(0, 'JPY')).toBe('JP¥0')
      expect(formatMinorAmount(123_456, 'JPY')).toBe('JP¥1,23,456')

      expect(formatMinorAmount(1_255, 'KWD')).toContain('1.255')
    })

    it('formats minor units for decimal form inputs without grouping symbols', () => {
      expect(formatMinorAmountForInput(0, 'INR')).toBe('0.00')
      expect(formatMinorAmountForInput(5, 'INR')).toBe('0.05')
      expect(formatMinorAmountForInput(123_456, 'USD')).toBe('1234.56')
      expect(formatMinorAmountForInput(123_456, 'JPY')).toBe('123456')
      expect(formatMinorAmountForInput(1_255, 'KWD')).toBe('1.255')
    })
  })
})

describe('lib/trips/expenses — optimistic edit versions', () => {
  it('accepts the version originally loaded and rejects stale or missing versions', () => {
    const original = '2026-12-08T10:00:00.000Z'
    expect(isExpenseVersionCurrent(original, original)).toBe(true)
    expect(isExpenseVersionCurrent(original, '2026-12-08T10:00:01.000Z')).toBe(false)
    expect(isExpenseVersionCurrent(undefined, original)).toBe(false)
    expect(isExpenseVersionCurrent('not-a-date', original)).toBe(false)
    expect(isExpenseVersionCurrent(original, '')).toBe(false)
  })
})

describe('lib/trips/expenses — splitting logic', () => {
  describe('splitAmountEqually', () => {
    it('splits evenly divisible amounts identically across participants', () => {
      expect(splitAmountEqually(12_000, ['aman', 'riya', 'karan'])).toEqual([
        { memberId: 'aman', amountMinor: 4_000 },
        { memberId: 'riya', amountMinor: 4_000 },
        { memberId: 'karan', amountMinor: 4_000 },
      ])
    })

    it('assigns non-divisible remainder one minor unit at a time from the start', () => {
      expect(splitAmountEqually(100, ['aman', 'riya', 'karan'])).toEqual([
        { memberId: 'aman', amountMinor: 34 },
        { memberId: 'riya', amountMinor: 33 },
        { memberId: 'karan', amountMinor: 33 },
      ])

      expect(splitAmountEqually(101, ['aman', 'riya', 'karan'])).toEqual([
        { memberId: 'aman', amountMinor: 34 },
        { memberId: 'riya', amountMinor: 34 },
        { memberId: 'karan', amountMinor: 33 },
      ])
    })

    it('handles amounts smaller than the number of participants', () => {
      expect(splitAmountEqually(2, ['a', 'b', 'c', 'd', 'e'])).toEqual([
        { memberId: 'a', amountMinor: 1 },
        { memberId: 'b', amountMinor: 1 },
        { memberId: 'c', amountMinor: 0 },
        { memberId: 'd', amountMinor: 0 },
        { memberId: 'e', amountMinor: 0 },
      ])
    })

    it('handles single participant and zero amounts', () => {
      expect(splitAmountEqually(7_555, ['aman'])).toEqual([{ memberId: 'aman', amountMinor: 7_555 }])
      expect(splitAmountEqually(0, ['aman', 'riya'])).toEqual([
        { memberId: 'aman', amountMinor: 0 },
        { memberId: 'riya', amountMinor: 0 },
      ])
    })

    it('returns an empty list for empty participants or invalid minor amounts', () => {
      expect(splitAmountEqually(1_000, [])).toEqual([])
      expect(splitAmountEqually(-100, ['aman', 'riya'])).toEqual([])
      expect(splitAmountEqually(10.5, ['aman', 'riya'])).toEqual([])
      expect(splitAmountEqually(Number.NaN, ['aman'])).toEqual([])
      expect(splitAmountEqually(Number.POSITIVE_INFINITY, ['aman'])).toEqual([])
      expect(splitAmountEqually(Number.MAX_SAFE_INTEGER + 1, ['aman', 'riya'])).toEqual([])
    })

    it('BUG-2 REGRESSION: rejects blank or whitespace-only participant IDs (see EXPENSE_ENGINE_AUDIT.md)', () => {
      expect(
        splitAmountEqually(1_000, ['aman', '']),
        'splitAmountEqually should reject blank memberId "" instead of producing invalid splits',
      ).toEqual([])

      expect(
        splitAmountEqually(1_000, ['   ']),
        'splitAmountEqually should reject whitespace-only memberId instead of producing invalid splits',
      ).toEqual([])
    })

    it('BUG-2 REGRESSION: rejects duplicate participant IDs (see EXPENSE_ENGINE_AUDIT.md)', () => {
      expect(
        splitAmountEqually(1_000, ['aman', 'aman']),
        'splitAmountEqually should reject duplicate participant IDs instead of emitting splits rejected by validateExpense',
      ).toEqual([])
    })
  })

  describe('sumExpenseSplits & exactSplitsMatchTotal', () => {
    it('sums exact splits and confirms totals match the original amount', () => {
      const splits: TripExpenseSplit[] = [
        { memberId: 'aman', amountMinor: 6_500 },
        { memberId: 'riya', amountMinor: 3_500 },
        { memberId: 'karan', amountMinor: 0 },
      ]
      expect(sumExpenseSplits(splits)).toBe(10_000)
      expect(exactSplitsMatchTotal(10_000, splits)).toBe(true)
    })

    it('rejects empty splits, mismatched totals, negative shares, and non-integer shares', () => {
      expect(exactSplitsMatchTotal(1_000, [])).toBe(false)
      expect(
        exactSplitsMatchTotal(1_000, [
          { memberId: 'aman', amountMinor: 600 },
          { memberId: 'riya', amountMinor: 399 },
        ]),
      ).toBe(false)
      expect(
        exactSplitsMatchTotal(1_000, [
          { memberId: 'aman', amountMinor: 600 },
          { memberId: 'riya', amountMinor: 401 },
        ]),
      ).toBe(false)
      expect(
        exactSplitsMatchTotal(1_000, [
          { memberId: 'aman', amountMinor: 1_200 },
          { memberId: 'riya', amountMinor: -200 },
        ]),
      ).toBe(false)
      expect(
        exactSplitsMatchTotal(1_000, [
          { memberId: 'aman', amountMinor: 500.5 },
          { memberId: 'riya', amountMinor: 499.5 },
        ]),
      ).toBe(false)
      expect(
        exactSplitsMatchTotal(1_000, [{ memberId: 'aman', amountMinor: Number.NaN }]),
      ).toBe(false)
      expect(exactSplitsMatchTotal(1_000, [{ memberId: '', amountMinor: 1_000 }])).toBe(false)
      expect(exactSplitsMatchTotal(1_000, [
        { memberId: 'aman', amountMinor: 500 },
        { memberId: 'aman', amountMinor: 500 },
      ])).toBe(false)
      expect(
        exactSplitsMatchTotal(Number.MAX_SAFE_INTEGER + 1, [
          { memberId: 'aman', amountMinor: Number.MAX_SAFE_INTEGER + 1 },
        ]),
      ).toBe(false)
    })

    it('BUG-1 REGRESSION: rejects unsafe integer amountMinor and overflowing split sums (see EXPENSE_ENGINE_AUDIT.md)', () => {
      // Mathematically 9007199254740991 + 2 = 9007199254740993 !== 9007199254740992,
      // but IEEE-754 float rounding evaluates (MAX_SAFE_INTEGER + 2) === (MAX_SAFE_INTEGER + 1) as true.
      const unsafeTotal = Number.MAX_SAFE_INTEGER + 1
      const overflowingSplits: TripExpenseSplit[] = [
        { memberId: 'aman', amountMinor: Number.MAX_SAFE_INTEGER },
        { memberId: 'riya', amountMinor: 2 },
      ]

      expect(
        exactSplitsMatchTotal(unsafeTotal, overflowingSplits),
        'exactSplitsMatchTotal must return false when amountMinor or combined split sum exceeds Number.MAX_SAFE_INTEGER',
      ).toBe(false)
    })
  })
})

describe('lib/trips/expenses — deterministic property invariants', () => {
  it('equal splits always sum exactly to the original minor amount with max 1 minor-unit spread', () => {
    const rng = createPrng(20260410)

    for (let trial = 0; trial < 200; trial += 1) {
      const amountMinor = rng.nextInt(0, 5_000_000)
      const memberCount = rng.nextInt(1, 15)
      const memberIds = Array.from({ length: memberCount }, (_, idx) => `m-${idx}`)

      const splits = splitAmountEqually(amountMinor, memberIds)

      expect(splits).toHaveLength(memberCount)
      expect(sumExpenseSplits(splits)).toBe(amountMinor)
      expect(exactSplitsMatchTotal(amountMinor, splits)).toBe(true)

      const amounts = splits.map((s) => s.amountMinor)
      for (const share of amounts) {
        expect(Number.isSafeInteger(share)).toBe(true)
        expect(share).toBeGreaterThanOrEqual(0)
      }
      expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1)
    }
  })

  it('formatMinorAmountForInput -> parseAmountToMinorAllowZero round-trips identically across currencies', () => {
    const rng = createPrng(987654321)
    const currencies = ['INR', 'USD', 'JPY', 'KWD'] as const

    for (let trial = 0; trial < 120; trial += 1) {
      const currency = rng.pick(currencies)
      const amountMinor = rng.nextInt(0, 50_000_000)
      const formatted = formatMinorAmountForInput(amountMinor, currency)
      const reparsed = parseAmountToMinorAllowZero(formatted, currency)

      expect(reparsed, `Round-trip failed for ${currency} minor=${amountMinor} formatted="${formatted}"`).toBe(
        amountMinor,
      )
    }
  })
})
