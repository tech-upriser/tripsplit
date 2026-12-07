import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'

import { getFirestoreDb } from '@/lib/firebase/client'
import type { AuthUser } from '@/lib/auth/auth-service'

export interface UserProfile {
  uid: string
  displayName: string
  email: string
  photoURL: string | null
  createdAt?: unknown
  updatedAt?: unknown
  lastLoginAt?: unknown
}

function displayNameFor(user: AuthUser) {
  const suppliedName = user.displayName?.trim()
  if (suppliedName) return suppliedName

  const emailName = user.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim()
  return emailName
    ? emailName.replace(/\b\w/g, (letter) => letter.toUpperCase())
    : 'TripSplit traveller'
}

/**
 * Creates users/{uid} on first sign-in and refreshes the public profile fields
 * on later sign-ins. It never overwrites createdAt or unrelated profile fields.
 */
export async function syncUserProfile(user: AuthUser): Promise<void> {
  const db = getFirestoreDb()
  if (!db) {
    throw new Error('Firestore is not configured. Check the Firebase web app configuration.')
  }

  const profileRef = doc(db, 'users', user.uid)
  const profile = {
    uid: user.uid,
    displayName: displayNameFor(user),
    email: user.email?.trim().toLowerCase() ?? '',
    photoURL: user.photoURL,
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  }

  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(profileRef)

    if (existing.exists()) {
      transaction.set(profileRef, profile, { merge: true })
      return
    }

    transaction.set(profileRef, {
      ...profile,
      createdAt: serverTimestamp(),
    })
  })
}
