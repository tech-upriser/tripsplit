'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { AuthDialog, type AuthMode } from '@/components/auth/auth-dialog'
import { authService, type AuthResult, type AuthUser } from '@/lib/auth/auth-service'
import { postAuthDestination, rememberInviteIntent, takeInviteIntent } from '@/lib/auth/invite-intent'
import {
  consumeRecentSignup,
  syncUserProfile,
  takePreferredTripSplitId,
  updateUserDisplayName,
  type UserProfile,
} from '@/lib/data/user-profile-repository'

interface OpenAuthOptions {
  /** Invite code to continue with once the user is authenticated. */
  inviteCode?: string
}

interface AuthDialogContextValue {
  openAuth: (mode: AuthMode, options?: OpenAuthOptions) => void
  authUser: AuthUser | null
  userProfile: UserProfile | null
  authLoading: boolean
  firebaseConfigured: boolean
  signOut: () => Promise<AuthResult>
  updateDisplayName: (nextDisplayName: string) => Promise<UserProfile>
}

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null)

export function AuthDialogProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>('signup')
  const [inviteCode, setInviteCode] = useState<string | undefined>()
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  useEffect(() => {
    let active = true
    const unsubscribe = authService.subscribe((user) => {
      if (!active) return
      setAuthUser(user)
      setAuthLoading(false)

      if (!user) {
        setUserProfile(null)
        return
      }

      const preferredHandle = takePreferredTripSplitId()
      const recentSignup = consumeRecentSignup()
      const syncWithRetry = async () => {
        try {
          return await syncUserProfile(user, preferredHandle)
        } catch (firstError) {
          console.warn('TripSplit profile sync failed, retrying once.', firstError)
          await new Promise((resolve) => setTimeout(resolve, 1500))
          return syncUserProfile(user, preferredHandle)
        }
      }
      void syncWithRetry()
        .then((profile) => {
          if (!active) return
          setUserProfile(profile)

          if (recentSignup && profile.tripSplitId) {
            const requested = recentSignup.requestedHandle
            const fellBack = Boolean(requested && requested !== profile.handle)
            const description = fellBack
              ? `@${requested} was just claimed by another account, so your unique TripSplit ID is ${profile.tripSplitId}.`
              : `Share ${profile.tripSplitId} so friends can invite you to trips without sharing your email.`

            toast.success(`Your TripSplit ID is ${profile.tripSplitId}`, {
              description,
              duration: 9000,
              action: {
                label: 'Copy ID',
                onClick: () => {
                  void navigator.clipboard?.writeText(profile.tripSplitId)
                },
              },
            })
          }
        })
        .catch((error: unknown) => {
          console.error('TripSplit could not sync the signed-in user profile.', error)
          const code = (error as { code?: string } | null)?.code
          toast.error(
            code === 'permission-denied'
              ? 'Signed in, but the database rejected the profile update. The Firestore security rules may need to be published.'
              : 'You are signed in, though your profile details could not be synced just now.',
          )
        })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const openAuth = useCallback((nextMode: AuthMode, options?: OpenAuthOptions) => {
    setMode(nextMode)
    if (options?.inviteCode) {
      rememberInviteIntent(options.inviteCode)
      setInviteCode(options.inviteCode)
    } else {
      setInviteCode(undefined)
    }
    setOpen(true)
  }, [])

  const handleAuthSuccess = useCallback(() => {
    setOpen(false)
    const pendingCode = inviteCode ?? takeInviteIntent()
    setInviteCode(undefined)
    router.replace(postAuthDestination(pendingCode))
  }, [inviteCode, router])

  const signOut = useCallback(async () => {
    const result = await authService.signOut()
    if (result.ok) {
      setAuthUser(null)
      setUserProfile(null)
      router.replace('/')
    }
    return result
  }, [router])

  const updateDisplayName = useCallback(async (nextDisplayName: string) => {
    const updated = await updateUserDisplayName(nextDisplayName)
    setUserProfile(updated)
    setAuthUser((prev) => (prev ? { ...prev, displayName: updated.displayName } : prev))
    return updated
  }, [])

  const firebaseConfigured = authService.isConfigured()
  const value = useMemo(
    () => ({
      openAuth,
      authUser,
      userProfile,
      authLoading,
      firebaseConfigured,
      signOut,
      updateDisplayName,
    }),
    [openAuth, authUser, userProfile, authLoading, firebaseConfigured, signOut, updateDisplayName],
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
