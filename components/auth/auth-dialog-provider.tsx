'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'

import { AuthDialog, type AuthMode } from '@/components/auth/auth-dialog'

interface OpenAuthOptions {
  /** Invite code to continue with once the user is authenticated. */
  inviteCode?: string
}

interface AuthDialogContextValue {
  openAuth: (mode: AuthMode, options?: OpenAuthOptions) => void
}

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null)

export function AuthDialogProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>('signup')
  const [inviteCode, setInviteCode] = useState<string | undefined>()

  const openAuth = useCallback((nextMode: AuthMode, options?: OpenAuthOptions) => {
    setMode(nextMode)
    setInviteCode(options?.inviteCode)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openAuth }), [openAuth])

  return (
    <AuthDialogContext.Provider value={value}>
      {children}
      <AuthDialog
        open={open}
        onOpenChange={setOpen}
        mode={mode}
        onModeChange={setMode}
        inviteCode={inviteCode}
      />
    </AuthDialogContext.Provider>
  )
}

export function useAuthDialog() {
  const context = useContext(AuthDialogContext)
  if (!context) throw new Error('useAuthDialog must be used within AuthDialogProvider')
  return context
}
