import {
  createUserWithEmailAndPassword,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth'

import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client'
import type { SignInInput, SignUpInput } from '@/lib/validation/auth'

export type AuthErrorCode =
  | 'not-configured'
  | 'invalid-credentials'
  | 'email-in-use'
  | 'weak-password'
  | 'too-many-requests'
  | 'network'
  | 'unknown'

export type AuthResult =
  | { ok: true; message?: string }
  | { ok: false; code: AuthErrorCode; message: string }

export interface AuthUser {
  uid: string
  displayName: string | null
  email: string | null
  photoURL: string | null
}

export type AuthStateListener = (user: AuthUser | null) => void

export interface AuthService {
  signUp(input: Omit<SignUpInput, 'confirmPassword'>): Promise<AuthResult>
  signIn(input: SignInInput): Promise<AuthResult>
  sendPasswordReset(email: string): Promise<AuthResult>
  signOut(): Promise<AuthResult>
  subscribe(listener: AuthStateListener): () => void
  isConfigured(): boolean
}

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  code: 'not-configured',
  message:
    'Firebase is not configured in this environment yet. Add the NEXT_PUBLIC_FIREBASE_* values to .env.local and restart the development server.',
}

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  }
}

function mapFirebaseError(error: unknown): AuthResult {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : ''

  switch (code) {
    case 'auth/email-already-in-use':
      return {
        ok: false,
        code: 'email-in-use',
        message: 'An account already exists with this email. Try logging in instead.',
      }
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        ok: false,
        code: 'invalid-credentials',
        message: 'The email or password is incorrect. Check your details and try again.',
      }
    case 'auth/weak-password':
      return {
        ok: false,
        code: 'weak-password',
        message: 'Choose a stronger password with at least 8 characters.',
      }
    case 'auth/too-many-requests':
      return {
        ok: false,
        code: 'too-many-requests',
        message: 'There have been too many attempts. Wait a little and try again.',
      }
    case 'auth/network-request-failed':
      return {
        ok: false,
        code: 'network',
        message: 'A network error interrupted the request. Check your connection and try again.',
      }
    case 'auth/operation-not-allowed':
      return {
        ok: false,
        code: 'not-configured',
        message: 'Email/Password sign-in is not enabled in Firebase Authentication. Enable it in the Firebase Console.',
      }
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return {
        ok: false,
        code: 'not-configured',
        message: 'Firebase rejected this configuration. Check the web app values in .env.local.',
      }
    default:
      return {
        ok: false,
        code: 'unknown',
        message: 'Firebase could not complete this request. Please try again.',
      }
  }
}

const firebaseAuthService: AuthService = {
  isConfigured: isFirebaseConfigured,

  async signUp(input) {
    const auth = getFirebaseAuth()
    if (!auth) return NOT_CONFIGURED

    try {
      const credential = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password)

      try {
        await updateProfile(credential.user, { displayName: input.fullName.trim() })
      } catch {
        // Account creation already succeeded. Do not tell the user it failed
        // and invite them to retry, which could lead to a duplicate account.
      }

      return { ok: true }
    } catch (error) {
      return mapFirebaseError(error)
    }
  },

  async signIn(input) {
    const auth = getFirebaseAuth()
    if (!auth) return NOT_CONFIGURED

    try {
      await signInWithEmailAndPassword(auth, input.email.trim(), input.password)
      return { ok: true }
    } catch (error) {
      return mapFirebaseError(error)
    }
  },

  async sendPasswordReset(email) {
    const auth = getFirebaseAuth()
    if (!auth) return NOT_CONFIGURED

    try {
      await sendPasswordResetEmail(auth, email.trim())
      return {
        ok: true,
        message: 'Password reset instructions have been sent if an account exists for that email.',
      }
    } catch (error) {
      return mapFirebaseError(error)
    }
  },

  async signOut() {
    const auth = getFirebaseAuth()
    if (!auth) return NOT_CONFIGURED

    try {
      await firebaseSignOut(auth)
      return { ok: true }
    } catch (error) {
      return mapFirebaseError(error)
    }
  },

  subscribe(listener) {
    const auth = getFirebaseAuth()
    if (!auth) {
      listener(null)
      return () => undefined
    }

    return firebaseOnAuthStateChanged(auth, (user) => listener(user ? toAuthUser(user) : null))
  },
}

export const authService: AuthService = firebaseAuthService
