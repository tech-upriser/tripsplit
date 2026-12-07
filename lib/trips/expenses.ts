import type { TripExpenseSplit } from '@/lib/types/expense'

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
  const normalized = value.trim().replace(/,/g, '')
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null

  const digits = currencyFractionDigits(currency)
  const [wholePart, fractionPart = ''] = normalized.split('.')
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

/** The remainder is assigned one smallest unit at a time, so shares always add up exactly. */
export function splitAmountEqually(amountMinor: number, memberIds: string[]): TripExpenseSplit[] {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0 || memberIds.length === 0) return []

  const base = Math.floor(amountMinor / memberIds.length)
  const remainder = amountMinor % memberIds.length

  return memberIds.map((memberId, index) => ({
    memberId,
    amountMinor: base + (index < remainder ? 1 : 0),
  }))
}

export function sumExpenseSplits(splits: TripExpenseSplit[]) {
  return splits.reduce((total, split) => total + split.amountMinor, 0)
}

export function exactSplitsMatchTotal(amountMinor: number, splits: TripExpenseSplit[]) {
  return splits.length > 0 &&
    splits.every((split) => Number.isSafeInteger(split.amountMinor) && split.amountMinor >= 0) &&
    sumExpenseSplits(splits) === amountMinor
}
