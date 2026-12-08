import type { TripExpenseSplit } from '@/lib/types/expense'

/**
 * Compare the version captured when an editor opened an expense with the
 * latest persisted version. Millisecond precision matches ISO values exposed
 * by Firestore Timestamp.toDate().
 */
export function isExpenseVersionCurrent(expectedUpdatedAt: string | undefined, actualUpdatedAt: string): boolean {
  if (!expectedUpdatedAt || !actualUpdatedAt) return false
  const expected = Date.parse(expectedUpdatedAt)
  const actual = Date.parse(actualUpdatedAt)
  return Number.isFinite(expected) && Number.isFinite(actual) && expected === actual
}

export function currencyFractionDigits(currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

export function parseAmountToMinorAllowZero(value: string, currency: string): number | null {
  const input = value.trim()
  const match = /^(?:(\d+)|([1-9]\d{0,2}(?:,\d{3})+)|([1-9]\d?(?:,\d{2})*,\d{3}))(?:\.(\d+))?$/.exec(input)
  if (!match) return null

  const wholePart = (match[1] ?? match[2] ?? match[3] ?? '').replace(/,/g, '')
  const fractionPart = match[4] ?? ''
  const digits = currencyFractionDigits(currency)
  if (fractionPart.length > digits) return null

  const factor = 10 ** digits
  const fraction = fractionPart.padEnd(digits, '0')
  const minor = Number(wholePart) * factor + Number(fraction || 0)

  return Number.isSafeInteger(minor) && minor >= 0 ? minor : null
}

/** Parse a decimal amount into the currency's smallest unit without floating-point rounding. */
export function parseAmountToMinor(value: string, currency: string): number | null {
  const amount = parseAmountToMinorAllowZero(value, currency)
  return amount !== null && amount > 0 ? amount : null
}

export function formatMinorAmount(amountMinor: number, currency: string) {
  const digits = currencyFractionDigits(currency)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amountMinor / 10 ** digits)
}

export function formatMinorAmountForInput(amountMinor: number, currency: string) {
  const digits = currencyFractionDigits(currency)
  return (amountMinor / 10 ** digits).toFixed(digits)
}

/** Sum minor-unit shares without allowing IEEE-754 overflow to silently round. */
export function sumExpenseSplits(splits: TripExpenseSplit[]) {
  let total = 0
  for (const split of splits) {
    if (!Number.isSafeInteger(split.amountMinor)) {
      throw new RangeError('Expense split amounts must be safe integers.')
    }
    const nextTotal = total + split.amountMinor
    if (!Number.isSafeInteger(nextTotal)) {
      throw new RangeError('Combined expense splits are too large to calculate safely.')
    }
    total = nextTotal
  }
  return total
}

/** The remainder is assigned one smallest unit at a time, so shares always add up exactly. */
export function splitAmountEqually(amountMinor: number, memberIds: string[]): TripExpenseSplit[] {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor < 0 ||
    memberIds.length === 0 ||
    memberIds.some((memberId) => typeof memberId !== 'string' || memberId.trim().length === 0) ||
    new Set(memberIds).size !== memberIds.length
  ) {
    return []
  }

  const base = Math.floor(amountMinor / memberIds.length)
  const remainder = amountMinor % memberIds.length

  return memberIds.map((memberId, index) => ({
    memberId,
    amountMinor: base + (index < remainder ? 1 : 0),
  }))
}

export function exactSplitsMatchTotal(amountMinor: number, splits: TripExpenseSplit[]) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0 || splits.length === 0) return false

  const seenMemberIds = new Set<string>()
  let total = 0
  for (const split of splits) {
    if (
      typeof split.memberId !== 'string' ||
      split.memberId.trim().length === 0 ||
      seenMemberIds.has(split.memberId) ||
      !Number.isSafeInteger(split.amountMinor) ||
      split.amountMinor < 0
    ) return false

    seenMemberIds.add(split.memberId)
    total += split.amountMinor
    if (!Number.isSafeInteger(total)) return false
  }
  return total === amountMinor
}
