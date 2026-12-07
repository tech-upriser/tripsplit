import { describe, expect, it } from 'vitest'

import {
  getEligibleExpenseMemberIds,
  isMemberEligibleForExpense,
  type MembershipWindow,
} from '@/lib/trips/membership'

const members: MembershipWindow[] = [
  { id: 'aman', status: 'joined', joinedAt: '2026-12-01T08:00:00.000Z' },
  { id: 'riya', status: 'joined', joinedAt: '2026-12-01T08:00:00.000Z', leftAt: '2026-12-04T12:00:00.000Z' },
  { id: 'neha', status: 'joined', joinedAt: '2026-12-04T09:00:00.000Z' },
  { id: 'pending', status: 'pending-invite' },
]

describe('trip member expense eligibility', () => {
  it('includes a member at the exact join timestamp', () => {
    expect(isMemberEligibleForExpense(members[0]!, '2026-12-01T08:00:00.000Z')).toBe(true)
  })

  it('excludes a late joiner from an expense incurred before they joined', () => {
    expect(isMemberEligibleForExpense(members[2]!, '2026-12-03T18:00:00.000Z')).toBe(false)
  })

  it('includes a late joiner for an expense incurred after they joined', () => {
    expect(isMemberEligibleForExpense(members[2]!, '2026-12-04T10:00:00.000Z')).toBe(true)
  })

  it('uses an exclusive leave timestamp', () => {
    expect(isMemberEligibleForExpense(members[1]!, '2026-12-04T11:59:59.999Z')).toBe(true)
    expect(isMemberEligibleForExpense(members[1]!, '2026-12-04T12:00:00.000Z')).toBe(false)
  })

  it('keeps pending invitees out, even if included in an override list', () => {
    expect(isMemberEligibleForExpense(members[3]!, '2026-12-04T10:00:00.000Z', true)).toBe(false)
  })

  it('allows an explicit override for a former member on a fixed expense', () => {
    expect(isMemberEligibleForExpense(members[1]!, '2026-12-05T10:00:00.000Z', true)).toBe(true)
  })

  it('returns deterministic eligible member IDs with admin overrides', () => {
    expect(getEligibleExpenseMemberIds(members, '2026-12-03T18:00:00.000Z', ['riya'])).toEqual([
      'aman',
      'riya',
    ])
  })

  it('rejects missing or invalid membership timestamps', () => {
    expect(isMemberEligibleForExpense({ id: 'missing', status: 'joined' }, '2026-12-03T10:00:00Z')).toBe(false)
    expect(isMemberEligibleForExpense({ id: 'bad', status: 'joined', joinedAt: 'not-a-date' }, '2026-12-03T10:00:00Z')).toBe(false)
  })
})
