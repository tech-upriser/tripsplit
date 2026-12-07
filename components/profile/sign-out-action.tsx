'use client'

import { ChevronRight, LogIn, LogOut } from 'lucide-react'
import { toast } from 'sonner'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { cn } from '@/lib/utils'

export function SignOutAction({ rowClass }: { rowClass: string }) {
  const { authUser, authLoading, openAuth, signOut } = useAuthDialog()

  async function handleSignOut() {
    const result = await signOut()
    if (!result.ok) toast.error(result.message)
  }

  if (!authUser) {
    return (
      <li>
        <button
          type="button"
          disabled={authLoading}
          onClick={() => openAuth('login')}
          data-testid="profile-sign-in-button"
          className={cn(rowClass, 'hover:bg-muted/60 active:bg-muted')}
        >
          <span className="flex min-w-0 items-center gap-3.5">
            <LogIn className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-medium">Sign in to your account</span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </li>
    )
  }

  return (
    <li>
      <button
        type="button"
        disabled={authLoading}
        onClick={handleSignOut}
        data-testid="profile-sign-out-button"
        className={cn(rowClass, 'hover:bg-muted/60 active:bg-muted')}
      >
        <span className="flex min-w-0 items-center gap-3.5">
          <LogOut className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-medium">Sign out</span>
        </span>
      </button>
    </li>
  )
}
