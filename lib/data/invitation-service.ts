import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type FirestoreError,
} from 'firebase/firestore'

import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'
import { formatTripSplitId, normalizeTripSplitHandle, validateTripSplitId } from '@/lib/trips/user-id'
import type { PublicUserProfile, TripInvitation, TripInvitationStatus } from '@/lib/types/invitation'

export type LookupUserResult =
  | { ok: true; profile: PublicUserProfile }
  | { ok: false; code: 'invalid' | 'not-found' | 'not-configured' | 'unknown'; message: string }

export type SendInvitationResult =
  | { ok: true; invitationId: string }
  | {
      ok: false
      code:
        | 'unauthenticated'
        | 'self-invite'
        | 'already-member'
        | 'already-invited'
        | 'not-admin'
        | 'trip-closed'
        | 'not-found'
        | 'permission-denied'
        | 'unknown'
      message: string
    }

export type RespondInvitationResult =
  | { ok: true; tripId: string }
  | {
      ok: false
      code:
        | 'unauthenticated'
        | 'not-found'
        | 'not-pending'
        | 'already-member'
        | 'trip-closed'
        | 'permission-denied'
        | 'unknown'
      message: string
    }

function firebaseErrorCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
}

function asIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return value
  return ''
}

function mapInvitation(id: string, data: Record<string, unknown>): TripInvitation {
  const rawStatus = data.status
  const status: TripInvitationStatus =
    rawStatus === 'accepted' || rawStatus === 'declined' || rawStatus === 'cancelled'
      ? rawStatus
      : 'pending'

  return {
    id,
    tripId: typeof data.tripId === 'string' ? data.tripId : '',
    tripName: typeof data.tripName === 'string' ? data.tripName : 'Shared trip',
    tripOrigin: typeof data.tripOrigin === 'string' ? data.tripOrigin : undefined,
    tripDestination: typeof data.tripDestination === 'string' ? data.tripDestination : undefined,
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Trip organiser',
    senderTripSplitId: typeof data.senderTripSplitId === 'string' ? data.senderTripSplitId : '',
    recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : '',
    recipientName: typeof data.recipientName === 'string' ? data.recipientName : 'Traveller',
    recipientTripSplitId: typeof data.recipientTripSplitId === 'string' ? data.recipientTripSplitId : '',
    status,
    createdAt: asIso(data.createdAt),
    updatedAt: asIso(data.updatedAt),
  }
}

/** Deterministic document ID prevents duplicate pending invitations for the same trip & recipient. */
export function invitationDocId(tripId: string, recipientUid: string): string {
  return `${tripId}_${recipientUid}`
}

/**
 * Exact-ID lookup on `publicProfiles/{handle}`. Never enumerates users and never
 * reads private account documents or email addresses.
 */
export async function findPublicProfileByTripSplitId(rawId: string): Promise<LookupUserResult> {
  const validationError = validateTripSplitId(rawId)
  if (validationError) {
    return { ok: false, code: 'invalid', message: validationError }
  }

  const db = getFirestoreDb()
  if (!db) {
    return { ok: false, code: 'not-configured', message: 'Friend search is temporarily unavailable.' }
  }

  const handle = normalizeTripSplitHandle(rawId)
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', handle))
    if (!snap.exists()) {
      return { ok: false, code: 'not-found', message: "We couldn't find this TripSplit ID." }
    }
    const data = snap.data()
    return {
      ok: true,
      profile: {
        uid: typeof data.uid === 'string' ? data.uid : '',
        handle: typeof data.handle === 'string' ? data.handle : handle,
        tripSplitId: typeof data.tripSplitId === 'string' ? data.tripSplitId : formatTripSplitId(handle),
        displayName: typeof data.displayName === 'string' ? data.displayName : 'TripSplit traveller',
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
      },
    }
  } catch {
    return { ok: false, code: 'unknown', message: 'Could not search for this TripSplit ID right now. Please try again.' }
  }
}

/**
 * Sends a genuine in-app invitation from the Trip Admin to a registered user by
 * their public profile. Rejects self-invites, existing members, closed trips,
 * and duplicate pending invitations atomically.
 */
export async function sendTripInvitation(
  tripId: string,
  recipient: PublicUserProfile,
): Promise<SendInvitationResult> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in before inviting travellers.' }
  }
  if (!recipient.uid || recipient.uid === user.uid) {
    return { ok: false, code: 'self-invite', message: 'You are already in this trip.' }
  }

  const id = invitationDocId(tripId, recipient.uid)
  const tripRef = doc(db, 'trips', tripId)
  const senderMemberRef = doc(db, 'trips', tripId, 'members', user.uid)
  const recipientMemberRef = doc(db, 'trips', tripId, 'members', recipient.uid)
  const senderProfileRef = doc(db, 'users', user.uid)
  const invitationRef = doc(db, 'tripInvitations', id)

  try {
    return await runTransaction(db, async (transaction) => {
      const [tripSnap, senderMemberSnap, recipientMemberSnap, senderProfileSnap, existingInviteSnap] =
        await Promise.all([
          transaction.get(tripRef),
          transaction.get(senderMemberRef),
          transaction.get(recipientMemberRef),
          transaction.get(senderProfileRef),
          transaction.get(invitationRef),
        ])

      if (!tripSnap.exists()) {
        return { ok: false as const, code: 'not-found' as const, message: 'This trip could not be found.' }
      }
      const trip = tripSnap.data()
      if (trip.status !== 'active') {
        return { ok: false as const, code: 'trip-closed' as const, message: 'Closed trips cannot accept new invitations.' }
      }
      if (!senderMemberSnap.exists() || senderMemberSnap.data().status !== 'joined' || senderMemberSnap.data().role !== 'admin') {
        return { ok: false as const, code: 'not-admin' as const, message: 'Only the Trip Admin can send invitations.' }
      }
      if (recipientMemberSnap.exists()) {
        return {
          ok: false as const,
          code: 'already-member' as const,
          message:
            recipientMemberSnap.data().status === 'left'
              ? `${recipient.displayName} was previously part of this trip.`
              : `${recipient.displayName} is already a traveller in this trip.`,
        }
      }
      if (existingInviteSnap.exists() && existingInviteSnap.data().status === 'pending') {
        return {
          ok: false as const,
          code: 'already-invited' as const,
          message: `An invitation is already pending for ${recipient.tripSplitId}.`,
        }
      }

      const senderProfile = senderProfileSnap.exists() ? senderProfileSnap.data() : null
      const senderName =
        (typeof senderProfile?.displayName === 'string' && senderProfile.displayName.trim()) ||
        (typeof senderMemberSnap.data().name === 'string' && senderMemberSnap.data().name.trim()) ||
        user.displayName ||
        'Trip Admin'
      const senderTripSplitId =
        (typeof senderProfile?.tripSplitId === 'string' && senderProfile.tripSplitId) ||
        (typeof senderMemberSnap.data().tripSplitId === 'string' && senderMemberSnap.data().tripSplitId) ||
        ''

      transaction.set(invitationRef, {
        id,
        tripId,
        tripName: typeof trip.name === 'string' ? trip.name : 'Shared trip',
        tripOrigin: typeof trip.origin === 'string' ? trip.origin : '',
        tripDestination: typeof trip.destination === 'string' ? trip.destination : '',
        senderUid: user.uid,
        senderName,
        senderTripSplitId,
        recipientUid: recipient.uid,
        recipientName: recipient.displayName,
        recipientTripSplitId: recipient.tripSplitId,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      return { ok: true as const, invitationId: id }
    })
  } catch (error) {
    if (firebaseErrorCode(error) === 'permission-denied') {
      return { ok: false, code: 'permission-denied', message: 'You do not have permission to invite travellers to this trip.' }
    }
    return {
      ok: false,
      code: 'unknown',
      message: error instanceof Error ? error.message : 'Could not send invitation. Please try again.',
    }
  }
}

export async function cancelTripInvitation(invitationId: string): Promise<RespondInvitationResult> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in before cancelling an invitation.' }
  }

  const invitationRef = doc(db, 'tripInvitations', invitationId)
  try {
    return await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(invitationRef)
      if (!snap.exists()) {
        return { ok: false as const, code: 'not-found' as const, message: 'This invitation no longer exists.' }
      }
      const data = snap.data()
      if (data.status !== 'pending') {
        return { ok: false as const, code: 'not-pending' as const, message: 'Only pending invitations can be cancelled.' }
      }
      transaction.update(invitationRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      })
      return { ok: true as const, tripId: String(data.tripId ?? '') }
    })
  } catch (error) {
    if (firebaseErrorCode(error) === 'permission-denied') {
      return { ok: false, code: 'permission-denied', message: 'Only the Trip Admin can cancel this invitation.' }
    }
    return { ok: false, code: 'unknown', message: 'Could not cancel this invitation right now.' }
  }
}

/**
 * Atomically accepts a pending in-app invitation: creates the recipient's
 * privacy-safe membership doc (no email), updates trip `memberIds` and
 * `memberCount`, and marks the invitation `accepted`.
 */
export async function acceptTripInvitation(invitationId: string): Promise<RespondInvitationResult> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in before accepting this invitation.' }
  }

  const invitationRef = doc(db, 'tripInvitations', invitationId)
  const userProfileRef = doc(db, 'users', user.uid)

  try {
    return await runTransaction(db, async (transaction) => {
      const [inviteSnap, userProfileSnap] = await Promise.all([
        transaction.get(invitationRef),
        transaction.get(userProfileRef),
      ])

      if (!inviteSnap.exists()) {
        return { ok: false as const, code: 'not-found' as const, message: 'This invitation could not be found.' }
      }
      const invite = inviteSnap.data()
      if (invite.recipientUid !== user.uid) {
        return { ok: false as const, code: 'permission-denied' as const, message: 'This invitation belongs to another account.' }
      }
      if (invite.status !== 'pending') {
        return {
          ok: false as const,
          code: 'not-pending' as const,
          message:
            invite.status === 'accepted'
              ? 'You have already accepted this invitation.'
              : 'This invitation is no longer active.',
        }
      }

      const tripId = typeof invite.tripId === 'string' ? invite.tripId : ''
      if (!tripId) {
        return { ok: false as const, code: 'not-found' as const, message: 'This trip invitation is invalid.' }
      }

      const tripRef = doc(db, 'trips', tripId)
      const memberRef = doc(db, 'trips', tripId, 'members', user.uid)
      const memberSnap = await transaction.get(memberRef)
      if (memberSnap.exists()) {
        return { ok: false as const, code: 'already-member' as const, message: 'You are already a member of this trip.' }
      }

      const profile = userProfileSnap.exists() ? userProfileSnap.data() : null
      const displayName =
        (typeof profile?.displayName === 'string' && profile.displayName.trim()) ||
        (typeof invite.recipientName === 'string' && invite.recipientName.trim()) ||
        user.displayName?.trim() ||
        'TripSplit traveller'
      const tripSplitId =
        (typeof profile?.tripSplitId === 'string' && profile.tripSplitId) ||
        (typeof invite.recipientTripSplitId === 'string' && invite.recipientTripSplitId) ||
        ''

      transaction.set(memberRef, {
        userId: user.uid,
        name: displayName,
        tripSplitId,
        role: 'member',
        status: 'joined',
        joinedAt: serverTimestamp(),
        invitationId,
      })

      transaction.update(tripRef, {
        memberIds: arrayUnion(user.uid),
        memberCount: increment(1),
        updatedAt: serverTimestamp(),
      })

      transaction.update(invitationRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })

      return { ok: true as const, tripId }
    })
  } catch (error) {
    const code = firebaseErrorCode(error)
    if (code === 'permission-denied') {
      return {
        ok: false,
        code: 'trip-closed',
        message: 'This trip is closed or the invitation is no longer valid.',
      }
    }
    return {
      ok: false,
      code: 'unknown',
      message: error instanceof Error ? error.message : 'Could not accept this invitation. Please try again.',
    }
  }
}

export async function declineTripInvitation(invitationId: string): Promise<RespondInvitationResult> {
  const user = getFirebaseAuth()?.currentUser
  const db = getFirestoreDb()
  if (!user || !db) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in before responding to this invitation.' }
  }

  const invitationRef = doc(db, 'tripInvitations', invitationId)
  try {
    return await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(invitationRef)
      if (!snap.exists()) {
        return { ok: false as const, code: 'not-found' as const, message: 'This invitation could not be found.' }
      }
      const data = snap.data()
      if (data.recipientUid !== user.uid) {
        return { ok: false as const, code: 'permission-denied' as const, message: 'This invitation belongs to another account.' }
      }
      if (data.status !== 'pending') {
        return { ok: false as const, code: 'not-pending' as const, message: 'This invitation has already been handled.' }
      }

      transaction.update(invitationRef, {
        status: 'declined',
        updatedAt: serverTimestamp(),
      })
      return { ok: true as const, tripId: String(data.tripId ?? '') }
    })
  } catch (error) {
    if (firebaseErrorCode(error) === 'permission-denied') {
      return { ok: false, code: 'permission-denied', message: 'You cannot decline this invitation.' }
    }
    return { ok: false, code: 'unknown', message: 'Could not decline this invitation right now.' }
  }
}

export function subscribeToIncomingInvitations(
  recipientUid: string,
  onNext: (invitations: TripInvitation[]) => void,
  onError?: (error: FirestoreError) => void,
) {
  const db = getFirestoreDb()
  if (!db) {
    onNext([])
    return () => {}
  }

  const q = query(
    collection(db, 'tripInvitations'),
    where('recipientUid', '==', recipientUid),
    where('status', '==', 'pending'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((item) => mapInvitation(item.id, item.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      onNext(items)
    },
    (error) => {
      onError?.(error)
    },
  )
}

export function subscribeToTripInvitations(
  tripId: string,
  onNext: (invitations: TripInvitation[]) => void,
  onError?: (error: FirestoreError) => void,
) {
  const db = getFirestoreDb()
  if (!db) {
    onNext([])
    return () => {}
  }

  const q = query(
    collection(db, 'tripInvitations'),
    where('tripId', '==', tripId),
    where('status', '==', 'pending'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((item) => mapInvitation(item.id, item.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      onNext(items)
    },
    (error) => {
      onError?.(error)
    },
  )
}
