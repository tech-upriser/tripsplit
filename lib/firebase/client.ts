import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

const REQUIRED_FIREBASE_ENV = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID',
] as const

function readFirebaseEnvValues() {
  return {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  }
}

export function getMissingFirebaseEnvVars(): string[] {
  const values = readFirebaseEnvValues()
  return REQUIRED_FIREBASE_ENV.filter((key) => !values[key]?.trim())
}

let loggedMissingEnvWarning = false

function readFirebaseConfig(): FirebaseOptions | null {
  const values = readFirebaseEnvValues()
  const missing = getMissingFirebaseEnvVars()

  if (missing.length > 0) {
    if (typeof window !== 'undefined' && !loggedMissingEnvWarning && process.env.NODE_ENV !== 'test') {
      loggedMissingEnvWarning = true
      console.warn(
        `TripSplit Firebase configuration is incomplete. Missing environment variables: ${missing.join(', ')}.`,
      )
    }
    return null
  }

  return {
    apiKey: values.NEXT_PUBLIC_FIREBASE_API_KEY!,
    authDomain: values.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
    projectId: values.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
    appId: values.NEXT_PUBLIC_FIREBASE_APP_ID!,
    storageBucket: values.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: values.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || undefined,
  }
}

let firebaseApp: FirebaseApp | null = null
let firebaseAuth: Auth | null = null
let firestoreDb: Firestore | null = null

export function isFirebaseConfigured(): boolean {
  return readFirebaseConfig() !== null
}

export function getFirebaseApp(): FirebaseApp | null {
  if (firebaseApp) return firebaseApp
  const config = readFirebaseConfig()
  if (!config) return null

  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(config)
  return firebaseApp
}

export function getFirebaseAuth(): Auth | null {
  if (firebaseAuth) return firebaseAuth
  const app = getFirebaseApp()
  if (!app) return null

  firebaseAuth = getAuth(app)
  return firebaseAuth
}

/** Returns the configured Cloud Firestore database, or null before setup. */
export function getFirestoreDb(): Firestore | null {
  if (firestoreDb) return firestoreDb
  const app = getFirebaseApp()
  if (!app) return null

  firestoreDb = getFirestore(app)
  return firestoreDb
}
