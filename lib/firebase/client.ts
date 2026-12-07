import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

function readFirebaseConfig(): FirebaseOptions | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID

  // These core values are enough for Authentication. Storage and messaging
  // can be configured later when those Firebase products are introduced.
  if (!apiKey || !authDomain || !projectId || !appId) return null

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || undefined,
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

  // Firebase Auth restores a browser-persistent session after refresh.
  // This function is called by the client-side auth provider and form actions.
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
