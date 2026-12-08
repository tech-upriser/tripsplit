import { describe, expect, it } from 'vitest'

import { isRemoteImageSource } from '@/lib/images'

describe('isRemoteImageSource', () => {
  it('keeps local public assets eligible for Next.js image optimisation', () => {
    expect(isRemoteImageSource('/images/trip-cover.webp')).toBe(false)
  })

  it('bypasses the optimiser for secure user-supplied remote covers', () => {
    expect(isRemoteImageSource('https://firebasestorage.googleapis.com/v0/b/example/o/cover.png')).toBe(true)
  })

  it('does not treat insecure or malformed sources as remote image URLs', () => {
    expect(isRemoteImageSource('http://example.com/cover.png')).toBe(false)
    expect(isRemoteImageSource('not-a-url')).toBe(false)
  })
})
