import { doc, increment, runTransaction, serverTimestamp } from 'firebase/firestore'

import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'

export type LeaveTripResult =
  | { ok: true; tripId: string }
  | {
      ok: false
      code: 'not-configured' | 'not-found' | 'not-member' | 'admin-transfer-required' | 'already-left' | 'trip-closed' | 'permission-denied' | 'unknown'
      message: string
    }

/**
 * Marks a member as a former traveller without deleting their membership
 * record or historical expense identity. Admins cannot leave until ownership
 * transfer is implemented.
 */
export async function leaveTrip(tripId: string): Promise<LeaveTripResult> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()

  if (!user || !db) {
    return { ok: false, code: 'not-configured', message: 'Sign in and configure Firebase before leaving a trip.' }
  }

  try {
    return await runTransaction(db, async (transaction) => {
      const tripRef = doc(db, 'trips', tripId)
      const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
      const [tripSnapshot, memberSnapshot] = await Promise.all([
        transaction.get(tripRef),
        transaction.get(memberRef),
      ])

      if (!tripSnapshot.exists()) {
        return { ok: false as const, code: 'not-found' as const, message: 'This trip could not be found.' }
      }
      if (!memberSnapshot.exists()) {
        return { ok: false as const, code: 'not-member' as const, message: 'You are not a member of this trip.' }
      }

      const trip = tripSnapshot.data()
      const member = memberSnapshot.data()

      if (member.status !== 'joined') {
        return { ok: false as const, code: 'already-left' as const, message: 'You have already left this trip.' }
      }
      if (member.role === 'admin') {
        return {
          ok: false as const,
          code: 'admin-transfer-required' as const,
          message: 'The Trip Admin cannot leave until ownership transfer is available. Your trip is unchanged.',
        }
      }
      if (trip.status === 'closed') {
        return { ok: false as const, code: 'trip-closed' as const, message: 'This trip is already closed.' }
      }
      if (typeof trip.memberCount !== 'number' || trip.memberCount < 2) {
        return { ok: false as const, code: 'unknown' as const, message: 'The member count is inconsistent. Ask the Trip Admin to review this trip.' }
      }

      transaction.update(memberRef, {
        status: 'left',
        leftAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      transaction.update(tripRef, {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      })

      return { ok: true as const, tripId }
    })
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : ''

    if (code === 'permission-denied') {
      return {
        ok: false,
        code: 'permission-denied',
        message: 'Firestore denied this request. Deploy the latest firestore.rules file and try again.',
      }
    }

    return {
      ok: false,
      code: 'unknown',
      message: error instanceof Error ? error.message : 'You could not leave this trip. Please try again.',
    }
  }
}
