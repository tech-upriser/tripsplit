#!/usr/bin/env node
/**
 * Admin-authorized, auditable migration script for repairing legacy TripSplit
 * `trips/{tripId}` documents whose `memberIds` or `memberCount` fields are
 * missing or out of sync with `trips/{tripId}/members`.
 *
 * Runs in DRY-RUN mode by default. Pass `--apply` to commit changes.
 *
 * Prerequisites:
 *   1. Install `firebase-admin` in a temporary admin environment or workspace.
 *   2. Authenticate with Application Default Credentials (`GOOGLE_APPLICATION_CREDENTIALS`)
 *      for the target Firebase project.
 *   3. Take a Firestore export backup before applying changes.
 *
 * Usage:
 *   node scripts/repair-trip-memberships.mjs --project YOUR_FIREBASE_PROJECT_ID
 *   node scripts/repair-trip-memberships.mjs --project YOUR_FIREBASE_PROJECT_ID --apply
 */

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const projectFlagIndex = args.indexOf('--project')
const projectId =
  projectFlagIndex >= 0 && args[projectFlagIndex + 1]
    ? args[projectFlagIndex + 1]
    : process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || ''

if (!projectId) {
  console.error('Missing --project <FIREBASE_PROJECT_ID>. Refusing to run against an unknown project.')
  process.exit(1)
}

function isValidAuthUid(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed !== value) return false
  if (trimmed.includes('@') || trimmed.includes('/') || /\s/.test(trimmed)) return false
  return trimmed.length >= 2 && trimmed.length <= 128
}

function planRepair(tripId, tripData, memberDocs) {
  const rawMemberIds = Array.isArray(tripData.memberIds) ? tripData.memberIds : null
  const validExisting = []
  const seen = new Set()
  const invalidRemoved = []

  if (rawMemberIds) {
    for (const entry of rawMemberIds) {
      if (isValidAuthUid(entry)) {
        if (!seen.has(entry)) {
          seen.add(entry)
          validExisting.push(entry)
        }
      } else {
        invalidRemoved.push(String(entry))
      }
    }
  }

  const nextSet = new Set(validExisting)
  if (isValidAuthUid(tripData.createdBy)) nextSet.add(tripData.createdBy)

  let joinedCount = 0
  const pendingUids = new Set()

  for (const memberDoc of memberDocs) {
    const data = memberDoc.data()
    const uid = isValidAuthUid(data.userId) ? data.userId : isValidAuthUid(memberDoc.id) ? memberDoc.id : null
    if (!uid) continue
    if (data.status === 'pending-invite') {
      pendingUids.add(uid)
      continue
    }
    if (data.status === 'left') {
      nextSet.add(uid)
      continue
    }
    if (data.status === 'joined' || data.status === undefined) {
      joinedCount += 1
      nextSet.add(uid)
    }
  }

  for (const pendingUid of pendingUids) {
    if (pendingUid !== tripData.createdBy) nextSet.delete(pendingUid)
  }

  const nextMemberIds = [...nextSet]
  const nextMemberCount = joinedCount > 0 ? joinedCount : Math.max(1, nextMemberIds.length > 0 ? 1 : 0)
  const arraysEqual =
    rawMemberIds !== null &&
    rawMemberIds.length === nextMemberIds.length &&
    rawMemberIds.every((id, index) => id === nextMemberIds[index])
  const countEqual = typeof tripData.memberCount === 'number' && tripData.memberCount === nextMemberCount

  return {
    tripId,
    needsRepair: !arraysEqual || !countEqual,
    previousMemberIds: rawMemberIds,
    nextMemberIds,
    previousMemberCount: tripData.memberCount ?? null,
    nextMemberCount,
    invalidRemoved,
  }
}

async function main() {
  let adminAppModule
  let adminFirestoreModule
  try {
    adminAppModule = await import('firebase-admin/app')
    adminFirestoreModule = await import('firebase-admin/firestore')
  } catch {
    console.error('Could not load firebase-admin. Install firebase-admin in an operator environment before running this script.')
    process.exit(1)
  }

  const { initializeApp, applicationDefault } = adminAppModule
  const { getFirestore, FieldValue } = adminFirestoreModule

  initializeApp({
    credential: applicationDefault(),
    projectId,
  })

  const db = getFirestore()
  const tripsSnap = await db.collection('trips').get()
  console.log(`[${apply ? 'APPLY' : 'DRY-RUN'}] Project: ${projectId} | Inspecting ${tripsSnap.size} trips...`)

  let repairCount = 0
  for (const tripDoc of tripsSnap.docs) {
    const membersSnap = await tripDoc.ref.collection('members').get()
    const plan = planRepair(tripDoc.id, tripDoc.data(), membersSnap.docs)
    if (!plan.needsRepair) continue

    repairCount += 1
    console.log(JSON.stringify(plan))

    if (apply) {
      await tripDoc.ref.update({
        memberIds: plan.nextMemberIds,
        memberCount: plan.nextMemberCount,
        updatedAt: FieldValue.serverTimestamp(),
      })
    }
  }

  console.log(
    `[${apply ? 'APPLY' : 'DRY-RUN'}] Completed. ${repairCount} trip(s) ${apply ? 'repaired' : 'require repair'}.`,
  )
}

main().catch((error) => {
  console.error('Migration failed:', error)
  process.exit(1)
})
