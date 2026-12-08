import { afterEach, describe, expect, it } from 'vitest'

import { postAuthDestination, rememberInviteIntent, takeInviteIntent } from '@/lib/auth/invite-intent'
import { invitationDocId } from '@/lib/data/invitation-service'
import {
  formatTripSplitId,
  generateCandidateHandle,
  normalizeTripSplitHandle,
  validateTripSplitId,
} from '@/lib/trips/user-id'
import {
  buildTripInviteLink,
  buildWhatsAppInviteMessage,
  buildWhatsAppShareUrl,
} from '@/lib/trips/whatsapp'

describe('TripSplit public user IDs', () => {
  it('normalizes leading @ symbols, whitespace, and casing to lowercase handles', () => {
    expect(normalizeTripSplitHandle('@Shreya_4K8P')).toBe('shreya_4k8p')
    expect(normalizeTripSplitHandle('  @@AARAV_92JK  ')).toBe('aarav_92jk')
    expect(normalizeTripSplitHandle('riya_7m2q')).toBe('riya_7m2q')
  })

  it('formats normalized handles with a single leading @', () => {
    expect(formatTripSplitId('Shreya_4K8P')).toBe('@shreya_4k8p')
    expect(formatTripSplitId('@riya_7M2Q')).toBe('@riya_7m2q')
    expect(formatTripSplitId('')).toBe('')
  })

  it('validates allowed TripSplit ID formats', () => {
    expect(validateTripSplitId('@shreya_4K8P')).toBeUndefined()
    expect(validateTripSplitId('aarav_92jk')).toBeUndefined()
    expect(validateTripSplitId('@abc')).toBeUndefined()
    expect(validateTripSplitId('@traveller_2026_goa')).toBeUndefined()
  })

  it('rejects empty, malformed, too-short, too-long, and reserved TripSplit IDs', () => {
    expect(validateTripSplitId('')).toMatch(/Enter a TripSplit ID/i)
    expect(validateTripSplitId('@ab')).toMatch(/3 to 24 characters/i)
    expect(validateTripSplitId(`@${'a'.repeat(25)}`)).toMatch(/3 to 24 characters/i)
    expect(validateTripSplitId('@9aarav')).toMatch(/start with a letter/i)
    expect(validateTripSplitId('@_shreya')).toMatch(/start with a letter/i)
    expect(validateTripSplitId('@shreya_')).toMatch(/trailing or double underscores/i)
    expect(validateTripSplitId('@shreya__k')).toMatch(/trailing or double underscores/i)
    expect(validateTripSplitId('@shreya.k')).toMatch(/letters, numbers and underscores/i)
    expect(validateTripSplitId('@shreya@example.com')).toMatch(/letters, numbers and underscores/i)
    expect(validateTripSplitId('@admin')).toMatch(/reserved/i)
    expect(validateTripSplitId('@TripSplit')).toMatch(/reserved/i)
  })

  it('generates valid readable handles with suffixes and never leaks email domains', () => {
    const generated = generateCandidateHandle('Shreya Kapoor', '4K8P')
    expect(generated).toBe('shreya_4k8p')
    expect(validateTripSplitId(generated)).toBeUndefined()
    expect(generated).not.toContain('@')

    const randomGenerated = generateCandidateHandle('Aarav Mehta')
    expect(randomGenerated.startsWith('aarav_')).toBe(true)
    expect(validateTripSplitId(randomGenerated)).toBeUndefined()

    const fallback = generateCandidateHandle('   !!!   ', '92JK')
    expect(fallback).toBe('traveller_92jk')
    expect(validateTripSplitId(fallback)).toBeUndefined()
  })
})

describe('WhatsApp invitation helpers', () => {
  it('builds a clean join link using a normalized 6-character invite code', () => {
    expect(buildTripInviteLink('https://tripsplit.app/', 'rj 24-xq')).toBe(
      'https://tripsplit.app/home?join=RJ24XQ',
    )
    expect(buildTripInviteLink('', 'RJ24XQ')).toBe('/home?join=RJ24XQ')
  })

  it('rejects malformed invite codes when building invite links', () => {
    expect(() => buildTripInviteLink('https://tripsplit.app', 'BAD')).toThrow(
      /valid six-character trip invitation code/i,
    )
    expect(() => buildTripInviteLink('https://tripsplit.app', '1234567')).toThrow(
      /valid six-character trip invitation code/i,
    )
  })

  it('creates a friendly encoded WhatsApp share URL without exposing private emails', () => {
    const link = buildTripInviteLink('https://tripsplit.app', 'rj24xq')
    const message = buildWhatsAppInviteMessage('Rajasthan Roadtrip', link)
    expect(message).toContain('Rajasthan Roadtrip')
    expect(message).toContain('https://tripsplit.app/home?join=RJ24XQ')
    expect(message).not.toContain('@')

    const url = buildWhatsAppShareUrl('Rajasthan Roadtrip', link)
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('text')).toBe(message)

    // Falls back gracefully when trip name is blank
    expect(buildWhatsAppInviteMessage('   ', link)).toContain('group trip')
  })
})

describe('Deterministic invitation IDs and invite intent persistence', () => {
  const originalWindow = globalThis.window

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
    }
  })

  it('creates a deterministic document ID per trip and recipient pair', () => {
    expect(invitationDocId('trip-123', 'uid-456')).toBe('trip-123_uid-456')
    expect(invitationDocId('trip-123', 'uid-456')).toBe(invitationDocId('trip-123', 'uid-456'))
  })

  it('preserves and consumes pending join codes across signup/login redirects', () => {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value)
          },
          removeItem: (key: string) => {
            store.delete(key)
          },
        },
      },
    })

    rememberInviteIntent('rj 24-xq')
    expect(takeInviteIntent()).toBe('RJ24XQ')
    expect(takeInviteIntent()).toBeNull()

    expect(postAuthDestination('RJ24XQ')).toBe('/home?join=RJ24XQ&resume=1')
    expect(postAuthDestination(null)).toBe('/home')
  })

  it('tracks preferred custom TripSplit IDs and recent signup announcements while ignoring invalid handles', async () => {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value)
          },
          removeItem: (key: string) => {
            store.delete(key)
          },
        },
      },
    })

    const {
      consumeRecentSignup,
      markRecentSignup,
      rememberPreferredTripSplitId,
      takePreferredTripSplitId,
    } = await import('@/lib/data/user-profile-repository')

    // Ignores reserved/invalid handles
    rememberPreferredTripSplitId('@admin')
    expect(takePreferredTripSplitId()).toBeNull()

    // Persists and consumes valid handle once
    rememberPreferredTripSplitId('@Shreya_4K8P')
    expect(takePreferredTripSplitId()).toBe('shreya_4k8p')
    expect(takePreferredTripSplitId()).toBeNull()

    // Tracks recent signup for post-signup TripSplit ID announcement
    markRecentSignup('@Riya_7M2Q')
    expect(consumeRecentSignup()).toEqual({ requestedHandle: 'riya_7m2q' })
    expect(consumeRecentSignup()).toBeNull()

    markRecentSignup()
    expect(consumeRecentSignup()).toEqual({ requestedHandle: null })
  })
})
