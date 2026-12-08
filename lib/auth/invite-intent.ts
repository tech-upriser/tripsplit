import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

const STORAGE_KEY = 'tripsplit:pending-invite'

/**
 * Remembers an invite a visitor opened before signing in, so the post-auth
 * redirect can take them to that trip instead of the generic home page.
 * Only the code is stored; the trip is resolved server-side after sign-in.
 */
export function rememberInviteIntent(rawCode: string) {
  if (validateInviteCode(rawCode)) return
  try {
    window.sessionStorage.setItem(STORAGE_KEY, normalizeInviteCode(rawCode))
  } catch {
    // Storage can be unavailable (private mode); the invite simply isn't remembered.
  }
}

export function takeInviteIntent(): string | null {
  try {
    const code = window.sessionStorage.getItem(STORAGE_KEY)
    window.sessionStorage.removeItem(STORAGE_KEY)
    return code && !validateInviteCode(code) ? code : null
  } catch {
    return null
  }
}

/** Where to send a user right after a successful sign-up or log-in. */
export function postAuthDestination(inviteCode: string | null) {
  return inviteCode
    ? `/home?join=${encodeURIComponent(inviteCode)}&resume=1`
    : '/home'
}
