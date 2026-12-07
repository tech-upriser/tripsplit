'use client'

import { LogOut } from 'lucide-react'
import { toast } from 'sonner'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'

export function SignOutAction({ rowClass }: { rowClass: string }) {
  const { authUser, authLoading, signOut } = useAuthDialog()

  async function handleSignOut() {
    const result = await signOut()
    if (!result.ok) toast.error(result.message)
  }

  return (
    <li>
      <button
        type="button"
        disabled={!authUser || authLoading}
        onClick={handleSignOut}
        data-testid="profile-sign-out-button"
        className={rowClass}
      >
        <span className="flex min-w-0 items-center gap-3.5">
          <LogOut className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">Sign out</span>
            {!authUser && <span className="text-xs text-muted-foreground/80">Sign in to enable account actions</span>}
          </span>
        </span>
      </button>
    </li>
  )
}
