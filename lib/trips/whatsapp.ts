import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

/** Builds the shareable TripSplit invitation URL containing the six-character code. */
export function buildTripInviteLink(origin: string, rawCode: string): string {
  const code = normalizeInviteCode(rawCode)
  if (validateInviteCode(code)) {
    throw new Error('Enter a valid six-character trip invitation code.')
  }
  const cleanOrigin = origin.replace(/\/+$/, '')
  return `${cleanOrigin}/home?join=${encodeURIComponent(code)}`
}

/** Formats a friendly WhatsApp invitation message without exposing private user data. */
export function buildWhatsAppInviteMessage(tripName: string, inviteLink: string): string {
  const safeName = tripName.trim() || 'group'
  return `Hey! We're planning our trip on TripSplit. Join our ${safeName} trip here: ${inviteLink}`
}

/** Builds a standard WhatsApp share URL (`https://wa.me/?text=...`) requiring no API key. */
export function buildWhatsAppShareUrl(tripName: string, inviteLink: string): string {
  const text = buildWhatsAppInviteMessage(tripName, inviteLink)
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
