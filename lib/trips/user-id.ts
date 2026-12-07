const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'support',
  'help',
  'system',
  'root',
  'moderator',
  'tripsplit',
  'official',
  'security',
  'staff',
  'null',
  'undefined',
])

const HANDLE_PATTERN = /^[a-z][a-z0-9_]{2,23}$/
const SUFFIX_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

/**
 * Strips whitespace and an optional leading `@`, returning the canonical
 * lowercase handle used as the Firestore document ID in `publicProfiles/{handle}`.
 */
export function normalizeTripSplitHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase()
}

/** Formats a canonical handle for display with a leading `@`. */
export function formatTripSplitId(handleOrId: string): string {
  const handle = normalizeTripSplitHandle(handleOrId)
  return handle ? `@${handle}` : ''
}

/**
 * Validates a TripSplit ID / handle. Returns an error message when invalid,
 * or `undefined` when valid.
 */
export function validateTripSplitId(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return 'Enter a TripSplit ID.'

  const handle = normalizeTripSplitHandle(trimmed)
  if (handle.length < 3 || handle.length > 24) {
    return 'TripSplit IDs must be 3 to 24 characters long.'
  }
  if (!/^[a-z]/.test(handle)) {
    return 'TripSplit IDs must start with a letter.'
  }
  if (!HANDLE_PATTERN.test(handle)) {
    return 'Use only letters, numbers and underscores.'
  }
  if (handle.includes('__') || handle.endsWith('_')) {
    return 'Avoid trailing or double underscores in your TripSplit ID.'
  }
  if (RESERVED_HANDLES.has(handle)) {
    return 'That TripSplit ID is reserved. Try another one.'
  }
  return undefined
}

function randomSuffix(length = 4): string {
  const bytes = new Uint8Array(length)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length]).join('')
}

/**
 * Builds a readable base slug from a user's display name (never their email)
 * paired with a random 4-character alphanumeric suffix, e.g. `shreya_4k8p`.
 */
export function generateCandidateHandle(displayName?: string | null, suffix?: string): string {
  const rawFirst = (displayName ?? '').trim().split(/\s+/)[0] ?? ''
  let slug = rawFirst
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^[0-9]+/, '')
    .slice(0, 14)

  if (slug.length < 2) slug = 'traveller'
  if (RESERVED_HANDLES.has(slug)) slug = `${slug}er`

  const code = (suffix ?? randomSuffix(4))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 6) || randomSuffix(4)

  const handle = `${slug}_${code}`
  return validateTripSplitId(handle) ? `traveller_${randomSuffix(4)}` : handle
}
