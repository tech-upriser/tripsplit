import type { DateKey } from '@/lib/types/dashboard'

export const APP_TIME_ZONE = 'Asia/Kolkata'
const DAY_MS = 86_400_000

export function toDateKey(date: Date, timeZone = APP_TIME_ZONE): DateKey {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function parseDateKey(key: DateKey) {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

export function daysBetween(from: DateKey, to: DateKey) {
  return Math.round((parseDateKey(to) - parseDateKey(from)) / DAY_MS)
}

export function addDays(key: DateKey, days: number): DateKey {
  return new Date(parseDateKey(key) + days * DAY_MS).toISOString().slice(0, 10)
}

const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })

function parts(key: DateKey) {
  const date = new Date(parseDateKey(key))
  return {
    day: date.getUTCDate(),
    month: monthFormatter.format(date),
    year: date.getUTCFullYear(),
  }
}

/** "12–17 Dec", "28 Nov – 2 Dec", or with years when outside the current year. */
export function formatDateRange(start: DateKey, end: DateKey, today: DateKey) {
  const a = parts(start)
  const b = parts(end)
  const currentYear = parts(today).year

  if (a.year !== b.year) {
    return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`
  }
  const yearSuffix = a.year === currentYear ? '' : ` ${a.year}`
  if (a.month === b.month) {
    return a.day === b.day
      ? `${a.day} ${a.month}${yearSuffix}`
      : `${a.day}–${b.day} ${a.month}${yearSuffix}`
  }
  return `${a.day} ${a.month} – ${b.day} ${b.month}${yearSuffix}`
}

export function formatLongDate(date: Date, timeZone = APP_TIME_ZONE) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(date)
}

export function formatClockTime(date: Date, timeZone = APP_TIME_ZONE) {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(date)
}
