const formatters = new Map<string, Intl.NumberFormat>()

/** Formats an amount stored in minor units (e.g. paise) for display. */
export function formatMoney(minorUnits: number, currency = 'INR', locale = 'en-IN') {
  const key = `${locale}:${currency}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    })
    formatters.set(key, formatter)
  }
  return formatter.format(minorUnits / 100)
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}
