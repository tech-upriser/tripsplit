import { updateProfile } from 'firebase/auth'
import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore'

import type { AuthUser } from '@/lib/auth/auth-service'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase/client'
import {
  formatTripSplitId,
  generateCandidateHandle,
  normalizeTripSplitHandle,
  validateTripSplitId,
} from '@/lib/trips/user-id'

const PREFERRED_ID_STORAGE_KEY = 'tripsplit:preferred-handle'
const RECENT_SIGNUP_STORAGE_KEY = 'tripsplit:recent-signup'

export interface UserProfile {
  uid: string
  displayName: string
  email: string
  photoURL: string | null
  handle: string
  tripSplitId: string
  createdAt?: unknown
  updatedAt?: unknown
  lastLoginAt?: unknown
}

export type TripSplitIdAvailabilityStatus = 'available' | 'taken' | 'invalid' | 'unverified'

export interface TripSplitIdAvailabilityResult {
  available: boolean
  status: TripSplitIdAvailabilityStatus
  handle: string
  tripSplitId: string
  message?: string
}

export interface RecentSignupRecord {
  requestedHandle: string | null
}

function displayNameFor(user: AuthUser) {
  const suppliedName = user.displayName?.trim()
  if (suppliedName) return suppliedName

  const emailName = user.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim()
  return emailName
    ? emailName.replace(/\b\w/g, (letter) => letter.toUpperCase())
    : 'TripSplit traveller'
}

export function rememberPreferredTripSplitId(rawId: string) {
  const trimmed = rawId.trim()
  if (!trimmed || validateTripSplitId(trimmed)) return
  try {
    window.sessionStorage.setItem(PREFERRED_ID_STORAGE_KEY, normalizeTripSplitHandle(trimmed))
  } catch {
    // Ignore storage failures in private browsing.
  }
}

export function takePreferredTripSplitId(): string | null {
  try {
    const stored = window.sessionStorage.getItem(PREFERRED_ID_STORAGE_KEY)
    window.sessionStorage.removeItem(PREFERRED_ID_STORAGE_KEY)
    return stored && !validateTripSplitId(stored) ? stored : null
  } catch {
    return null
  }
}

export function markRecentSignup(requestedRawId?: string) {
  const normalized = requestedRawId?.trim() && !validateTripSplitId(requestedRawId)
    ? normalizeTripSplitHandle(requestedRawId)
    : null
  try {
    window.sessionStorage.setItem(
      RECENT_SIGNUP_STORAGE_KEY,
      JSON.stringify({ requestedHandle: normalized } satisfies RecentSignupRecord),
    )
  } catch {
    // Ignore storage failures in private browsing.
  }
}

export function consumeRecentSignup(): RecentSignupRecord | null {
  try {
    const raw = window.sessionStorage.getItem(RECENT_SIGNUP_STORAGE_KEY)
    window.sessionStorage.removeItem(RECENT_SIGNUP_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<RecentSignupRecord>
    return {
      requestedHandle:
        typeof parsed.requestedHandle === 'string' && !validateTripSplitId(parsed.requestedHandle)
          ? normalizeTripSplitHandle(parsed.requestedHandle)
          : null,
    }
  } catch {
    return null
  }
}

/**
 * Performs an exact-ID lookup on the zero-PII `handleClaims/{handle}` index
 * (and `publicProfiles/{handle}` when signed in) without enumerating users.
 */
export async function checkTripSplitIdAvailability(rawId: string): Promise<TripSplitIdAvailabilityResult> {
  const validationError = validateTripSplitId(rawId)
  const handle = normalizeTripSplitHandle(rawId)
  const tripSplitId = formatTripSplitId(handle)
  if (validationError) {
    return {
      available: false,
      status: 'invalid',
      handle,
      tripSplitId,
      message: validationError,
    }
  }

  const db = getFirestoreDb()
  if (!db) {
    return {
      available: false,
      status: 'unverified',
      handle,
      tripSplitId,
      message:
        'Could not verify availability right now. If this ID is already claimed, TripSplit will assign a unique ID automatically.',
    }
  }

  try {
    const claimSnap = await getDoc(doc(db, 'handleClaims', handle))
    if (claimSnap.exists()) {
      return {
        available: false,
        status: 'taken',
        handle,
        tripSplitId,
        message: `${tripSplitId} is already taken. Try another ID or leave blank to auto-generate.`,
      }
    }

    const signedInUser = getFirebaseAuth()?.currentUser
    if (signedInUser) {
      const profileSnap = await getDoc(doc(db, 'publicProfiles', handle))
      if (profileSnap.exists() && profileSnap.data().uid !== signedInUser.uid) {
        return {
          available: false,
          status: 'taken',
          handle,
          tripSplitId,
          message: `${tripSplitId} is already taken. Try another ID or leave blank to auto-generate.`,
        }
      }
    }

    return {
      available: true,
      status: 'available',
      handle,
      tripSplitId,
      message: `${tripSplitId} is available.`,
    }
  } catch {
    return {
      available: false,
      status: 'unverified',
      handle,
      tripSplitId,
      message:
        'Could not verify availability right now. If this ID is already claimed during signup, TripSplit will assign a unique ID automatically.',
    }
  }
}

/**
 * Atomically creates/refreshes private `users/{uid}`, public `publicProfiles/{handle}`,
 * and zero-PII `handleClaims/{handle}`. Ensures every user receives a unique, immutable
 * lowercase handle and never writes private email addresses into public collections.
 */
export async function syncUserProfile(user: AuthUser, preferredId?: string | null): Promise<UserProfile> {
  const db = getFirestoreDb()
  if (!db) {
    throw new Error('Profile sync is temporarily unavailable.')
  }

  const profileRef = doc(db, 'users', user.uid)
  const fallbackName = displayNameFor(user)
  const privateEmail = user.email?.trim().toLowerCase() ?? ''
  const preferredHandle =
    preferredId && !validateTripSplitId(preferredId) ? normalizeTripSplitHandle(preferredId) : null

  return runTransaction(db, async (transaction) => {
    const existingSnap = await transaction.get(profileRef)
    const existingData = existingSnap.exists() ? existingSnap.data() : null
    const existingDisplayName =
      typeof existingData?.displayName === 'string' && existingData.displayName.trim()
        ? existingData.displayName.trim()
        : fallbackName

    const existingHandle =
      typeof existingData?.handle === 'string' && !validateTripSplitId(existingData.handle)
        ? normalizeTripSplitHandle(existingData.handle)
        : null

    let handle = existingHandle

    if (!handle) {
      if (preferredHandle) {
        const preferredRef = doc(db, 'publicProfiles', preferredHandle)
        const preferredClaimRef = doc(db, 'handleClaims', preferredHandle)
        const [preferredSnap, preferredClaimSnap] = await Promise.all([
          transaction.get(preferredRef),
          transaction.get(preferredClaimRef),
        ])
        const claimedByOther =
          (preferredSnap.exists() && preferredSnap.data().uid !== user.uid) ||
          (preferredClaimSnap.exists() && (!preferredSnap.exists() || preferredSnap.data().uid !== user.uid))
        if (!claimedByOther) {
          handle = preferredHandle
        }
      }

      if (!handle) {
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const candidate = generateCandidateHandle(existingDisplayName)
          const candidateRef = doc(db, 'publicProfiles', candidate)
          const candidateClaimRef = doc(db, 'handleClaims', candidate)
          const [candidateSnap, candidateClaimSnap] = await Promise.all([
            transaction.get(candidateRef),
            transaction.get(candidateClaimRef),
          ])
          const claimedByOther =
            (candidateSnap.exists() && candidateSnap.data().uid !== user.uid) ||
            (candidateClaimSnap.exists() && (!candidateSnap.exists() || candidateSnap.data().uid !== user.uid))
          if (!claimedByOther) {
            handle = candidate
            break
          }
        }
      }

      if (!handle) {
        throw new Error('Could not assign a unique TripSplit ID right now. Please try signing in again.')
      }
    }

    const tripSplitId = formatTripSplitId(handle)
    const publicRef = doc(db, 'publicProfiles', handle)
    const claimRef = doc(db, 'handleClaims', handle)
    const [publicSnap, claimSnap] = await Promise.all([
      transaction.get(publicRef),
      transaction.get(claimRef),
    ])

    const resolvedName = existingSnap.exists() ? existingDisplayName : fallbackName
    const resolvedPhoto = user.photoURL ?? (typeof existingData?.photoURL === 'string' ? existingData.photoURL : null)

    if (existingSnap.exists()) {
      transaction.set(
        profileRef,
        {
          uid: user.uid,
          displayName: resolvedName,
          email: privateEmail || (typeof existingData?.email === 'string' ? existingData.email : ''),
          photoURL: resolvedPhoto,
          handle,
          tripSplitId,
          updatedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        },
        { merge: true },
      )
    } else {
      transaction.set(profileRef, {
        uid: user.uid,
        displayName: resolvedName,
        email: privateEmail,
        photoURL: resolvedPhoto,
        handle,
        tripSplitId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      })
    }

    if (publicSnap.exists()) {
      transaction.update(publicRef, {
        displayName: resolvedName,
        photoURL: resolvedPhoto,
        updatedAt: serverTimestamp(),
      })
    } else {
      transaction.set(publicRef, {
        uid: user.uid,
        handle,
        tripSplitId,
        displayName: resolvedName,
        photoURL: resolvedPhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    }

    if (!claimSnap.exists()) {
      transaction.set(claimRef, {
        claimed: true,
        createdAt: serverTimestamp(),
      })
    }

    return {
      uid: user.uid,
      displayName: resolvedName,
      email: privateEmail || (typeof existingData?.email === 'string' ? existingData.email : ''),
      photoURL: resolvedPhoto,
      handle,
      tripSplitId,
    }
  })
}

/**
 * Safely updates a signed-in user's display name across Firebase Auth, private
 * `users/{uid}`, and public `publicProfiles/{handle}` while preserving immutable TripSplit IDs.
 */
export async function updateUserDisplayName(nextDisplayName: string): Promise<UserProfile> {
  const trimmed = nextDisplayName.trim()
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Enter a display name between 2 and 80 characters.')
  }

  const auth = getFirebaseAuth()
  const authUser = auth?.currentUser
  const db = getFirestoreDb()
  if (!authUser || !db) {
    throw new Error('Sign in before editing your profile.')
  }

  const profileRef = doc(db, 'users', authUser.uid)

  const updated = await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(profileRef)
    if (!snap.exists()) {
      throw new Error('Your profile is still loading. Try again in a moment.')
    }
    const data = snap.data()
    const handle = typeof data.handle === 'string' ? normalizeTripSplitHandle(data.handle) : ''
    const tripSplitId = handle ? formatTripSplitId(handle) : ''
    const photoURL = typeof data.photoURL === 'string' ? data.photoURL : authUser.photoURL ?? null

    const publicRef = handle ? doc(db, 'publicProfiles', handle) : null
    const publicSnap = publicRef ? await transaction.get(publicRef) : null

    // Firestore transactions require all document reads before the first write.
    transaction.update(profileRef, {
      displayName: trimmed,
      updatedAt: serverTimestamp(),
    })

    if (publicRef && publicSnap?.exists()) {
      transaction.update(publicRef, {
        displayName: trimmed,
        updatedAt: serverTimestamp(),
      })
    }

    return {
      uid: authUser.uid,
      displayName: trimmed,
      email: typeof data.email === 'string' ? data.email : authUser.email ?? '',
      photoURL,
      handle,
      tripSplitId,
    }
  })

  try {
    await updateProfile(authUser, { displayName: trimmed })
  } catch {
    // Firestore profile already saved cleanly.
  }

  return updated
}
