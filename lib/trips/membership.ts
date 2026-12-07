export interface MembershipWindow {
  id: string
  status: 'joined' | 'left' | 'pending-invite'
  joinedAt?: string
  leftAt?: string
}

/**
 * Join time is inclusive and leave time exclusive. Explicit Admin overrides
 * allow fixed costs incurred outside a member's participation window.
 */
export function isMemberEligibleForExpense(
  member: MembershipWindow,
  incurredAt: string,
  explicitlyIncluded = false,
): boolean {
  if (member.status === 'pending-invite') return false
  if (explicitlyIncluded) return true
  if (!member.joinedAt) return false

  const incurredTime = Date.parse(incurredAt)
  const joinedTime = Date.parse(member.joinedAt)
  const leftTime = member.leftAt ? Date.parse(member.leftAt) : null

  if (!Number.isFinite(incurredTime) || !Number.isFinite(joinedTime)) return false
  if (leftTime !== null && !Number.isFinite(leftTime)) return false

  return joinedTime <= incurredTime && (leftTime === null || incurredTime < leftTime)
}

export function getEligibleExpenseMemberIds(
  members: readonly MembershipWindow[],
  incurredAt: string,
  includedMemberIdsOverride: readonly string[] = [],
): string[] {
  const overrides = new Set(includedMemberIdsOverride)
  return members
    .filter((member) => isMemberEligibleForExpense(member, incurredAt, overrides.has(member.id)))
    .map((member) => member.id)
}
