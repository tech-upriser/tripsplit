export const INVITE_CODE_LENGTH = 6

/**
 * Accepts a raw code ("ab12cd", "AB-12CD") or a pasted invite link
 * (".../join/AB12CD") and returns the uppercase code characters.
 */
export function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim()
  const fromLink = trimmed.match(/\/join\/([A-Za-z0-9-]+)/)
  const source = fromLink ? fromLink[1] : trimmed
  return source.replace(/[\s-]/g, '').toUpperCase()
}

export function validateInviteCode(raw: string): string | undefined {
  const code = normalizeInviteCode(raw)
  if (!code) return 'Enter the invite code your friend shared.'
  if (/[^A-Z0-9]/.test(code)) return 'Invite codes only contain letters and numbers.'
  if (code.length !== INVITE_CODE_LENGTH) {
    return `Invite codes are ${INVITE_CODE_LENGTH} characters long — you entered ${code.length}.`
  }
}
