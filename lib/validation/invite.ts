export const INVITE_CODE_LENGTH = 6

/**
 * Accepts a raw code, a /join/CODE path, or TripSplit's share link
 * format (/home?join=CODE).
 */
export function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim()
  const fromQuery = trimmed.match(/[?&]join=([A-Za-z0-9-]+)/i)
  const fromPath = trimmed.match(/\/join\/([A-Za-z0-9-]+)/i)
  const source = fromQuery?.[1] ?? fromPath?.[1] ?? trimmed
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
