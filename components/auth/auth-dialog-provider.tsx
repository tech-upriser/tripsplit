'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import { AuthDialog, type AuthMode } from '@/components/auth/auth-dialog'
import { syncUserProfile } from '@/lib/data/user-profile-repository'
import { toast } from 'sonner'
import { authService, type AuthResult, type AuthUser } from '@/lib/auth/auth-service'

interface OpenAuthOptions {
  /** Invite code to continue with once the user is authenticated. */
  inviteCode?: string
}

interface AuthDialogContextValue {
  openAuth: (mode: AuthMode, options?: OpenAuthOptions) => void
  authUser: AuthUser | null
  authLoading: boolean
  firebaseConfigured: boolean
  signOut: () => Promise<AuthResult>
}

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null)

export function AuthDialogProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>('signup')
  const [inviteCode, setInviteCode] = useState<string | undefined>()
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = authService.subscribe((user) => {
      setAuthUser(user)
      setAuthLoading(false)

      if (user) {
        void syncUserProfile(user).catch((error: unknown) => {
          console.error('TripSplit could not sync the signed-in user profile to Firestore.', error)
          toast.error('You are signed in, but your profile could not be saved. Check that Cloud Firestore is created and its security rules are deployed.')
        })
      }
    })
    return unsubscribe
  }, [])

  const openAuth = useCallback((nextMode: AuthMode, options?: OpenAuthOptions) => {
    setMode(nextMode)
    setInviteCode(options?.inviteCode)
    setOpen(true)
  }, [])

  const handleAuthSuccess = useCallback(() => {
    setOpen(false)
    const destination = inviteCode
      ? `/home?join=${encodeURIComponent(inviteCode)}`
      : '/home'
    router.replace(destination)
  }, [inviteCode, router])

  const signOut = useCallback(async () => {
    const result = await authService.signOut()
    if (result.ok) {
      setAuthUser(null)
      router.replace('/')
    }
    return result
  }, [router])

  const firebaseConfigured = authService.isConfigured()
  const value = useMemo(
    () => ({
      openAuth,
      authUser,
      authLoading,
      firebaseConfigured,
      signOut,
    }),
    [openAuth, authUser, authLoading, firebaseConfigured, signOut],
  )

  return (
    <AuthDialogContext.Provider value={value}>
      {children}
      <AuthDialog
        open={open}
        onOpenChange={setOpen}
        mode={mode}
        onModeChange={setMode}
        inviteCode={inviteCode}
        onSuccess={handleAuthSuccess}
      />
    </AuthDialogContext.Provider>
  )
}

export function useAuthDialog() {
  const context = useContext(AuthDialogContext)
  if (!context) throw new Error('useAuthDialog must be used within AuthDialogProvider')
  return context
}
