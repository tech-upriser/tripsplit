/**
 * Pure, auditable legacy trip membership reconciliation logic.
 *
 * Used by Admin-authorized migration tooling to inspect legacy `trips/{tripId}`
 * documents against their `trips/{tripId}/members` subcollection without ever
 * dropping former (`left`) members or exposing trips to pending invitees.
 */

export interface LegacyTripDocInput {
  id: string
  createdBy?: unknown
  memberIds?: unknown
  memberCount?: unknown
}

export interface LegacyMemberDocInput {
  id: string
  userId?: unknown
  role?: unknown
  status?: unknown
}

export interface TripMembershipRepairPlan {
  tripId: string
  needsRepair: boolean
  previousMemberIds: string[]
  nextMemberIds: string[]
  previousMemberCount: number | null
  nextMemberCount: number
  addedMemberIds: string[]
  invalidEntriesRemoved: string[]
  reasons: string[]
}

/**
 * Checks whether a value looks like a genuine Firebase Auth UID rather than an
 * email address, `@TripSplitID` handle, or whitespace/blank string.
 */
export function isValidAuthUid(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed !== value) return false
  if (trimmed.includes('@') || trimmed.includes('/') || /\s/.test(trimmed)) return false
  return trimmed.length >= 2 && trimmed.length <= 128
}

/**
 * Deduplicates and filters a raw `memberIds` array to valid Firebase Auth UIDs,
 * reporting any non-UID entries that were dropped.
 */
export function sanitizeMemberIds(raw: unknown): {
  validIds: string[]
  invalidEntries: string[]
  wasArray: boolean
} {
  if (!Array.isArray(raw)) {
    return { validIds: [], invalidEntries: [], wasArray: false }
  }

  const seen = new Set<string>()
  const validIds: string[] = []
  const invalidEntries: string[] = []

  for (const entry of raw) {
    if (isValidAuthUid(entry)) {
      if (!seen.has(entry)) {
        seen.add(entry)
        validIds.push(entry)
      }
    } else {
      invalidEntries.push(String(entry))
    }
  }

  return { validIds, invalidEntries, wasArray: true }
}

/**
 * Computes an auditable repair plan for a trip's parent `memberIds` and
 * `memberCount` based on its creator and `members` subcollection.
 *
 * Policy:
 * - Active (`joined`) and former (`left`) members MUST be included in `memberIds`
 *   so historical read access and expense/settlement records stay intact.
 * - Pending invitees (`pending-invite`) MUST NOT be added to `memberIds`.
 * - Existing valid UIDs already in `trip.memberIds` are preserved so historical
 *   access is never stripped automatically.
 * - `memberCount` reflects active (`joined`) members (minimum 1 when a valid
 *   creator or active participant exists).
 */
export function planTripMembershipRepair(
  trip: LegacyTripDocInput,
  members: LegacyMemberDocInput[],
): TripMembershipRepairPlan {
  const reasons: string[] = []
  const { validIds: existingValidIds, invalidEntries, wasArray } = sanitizeMemberIds(trip.memberIds)

  if (!wasArray) {
    reasons.push('Parent trip document is missing a valid memberIds array.')
  } else if (Array.isArray(trip.memberIds) && existingValidIds.length !== trip.memberIds.length) {
    if (invalidEntries.length > 0) {
      reasons.push(`Removed ${invalidEntries.length} non-UID or malformed entries from memberIds.`)
    } else {
      reasons.push('Removed duplicate entries from memberIds.')
    }
  }

  const nextSet = new Set<string>(existingValidIds)
  const addedMemberIds: string[] = []

  const addIfMissing = (uid: string, reasonLabel: string) => {
    if (!nextSet.has(uid)) {
      nextSet.add(uid)
      addedMemberIds.push(uid)
      reasons.push(reasonLabel)
    }
  }

  if (isValidAuthUid(trip.createdBy)) {
    addIfMissing(trip.createdBy, `Added creator UID (${trip.createdBy}) to memberIds.`)
  }

  let joinedCount = 0
  const pendingUids = new Set<string>()

  for (const member of members) {
    const uid = isValidAuthUid(member.userId)
      ? member.userId
      : isValidAuthUid(member.id)
        ? member.id
        : null
    if (!uid) continue

    if (member.status === 'pending-invite') {
      pendingUids.add(uid)
      continue
    }

    if (member.status === 'left') {
      addIfMissing(uid, `Preserved former member UID (${uid}) in memberIds for historical access.`)
      continue
    }

    // Default / explicit 'joined' active member
    if (member.status === 'joined' || member.status === undefined) {
      joinedCount += 1
      addIfMissing(uid, `Added joined member UID (${uid}) to memberIds.`)
    }
  }

  // Ensure pending invitees who are not the creator are never left in memberIds.
  for (const pendingUid of pendingUids) {
    if (pendingUid !== trip.createdBy && nextSet.has(pendingUid)) {
      nextSet.delete(pendingUid)
      reasons.push(`Removed pending invitee UID (${pendingUid}) from memberIds before acceptance.`)
    }
  }

  const nextMemberIds = [...nextSet]
  const previousMemberCount = typeof trip.memberCount === 'number' && Number.isFinite(trip.memberCount)
    ? trip.memberCount
    : null
  const nextMemberCount = joinedCount > 0 ? joinedCount : Math.max(1, nextMemberIds.length > 0 ? 1 : 0)

  if (previousMemberCount !== nextMemberCount) {
    reasons.push(
      `Reconciled memberCount from ${previousMemberCount ?? 'missing'} to ${nextMemberCount} active joined members.`,
    )
  }

  const arraysMatch =
    wasArray &&
    Array.isArray(trip.memberIds) &&
    trip.memberIds.length === nextMemberIds.length &&
    trip.memberIds.every((id, index) => id === nextMemberIds[index])

  const needsRepair = !arraysMatch || previousMemberCount !== nextMemberCount

  return {
    tripId: trip.id,
    needsRepair,
    previousMemberIds: existingValidIds,
    nextMemberIds,
    previousMemberCount,
    nextMemberCount,
    addedMemberIds,
    invalidEntriesRemoved: invalidEntries,
    reasons,
  }
}
