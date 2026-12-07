'use client'

import { CircleUserRound, Globe, LogOut } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { navHref } from '@/components/app-shell/nav-items'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { DemoScenario } from '@/lib/data/dashboard-repository'
import type { DashboardUser } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

export function ProfileMenu({
  user,
  isDemo,
  scenario,
  children,
  triggerClassName,
  side = 'bottom',
  align = 'end',
}: {
  user: DashboardUser
  isDemo: boolean
  scenario?: DemoScenario
  children: React.ReactNode
  triggerClassName?: string
  side?: 'top' | 'bottom' | 'right'
  align?: 'start' | 'center' | 'end'
}) {
  const { authUser, authLoading, signOut } = useAuthDialog()
  const displayName = authUser?.displayName || user.displayName
  const email = authUser?.email || user.email

  async function handleSignOut() {
    const result = await signOut()
    if (!result.ok) toast.error(result.message)
  }

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          'outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
          triggerClassName,
        )}
        aria-label={`Profile menu for ${displayName}`}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent side={side} align={align} sideOffset={10} className="w-72 gap-0 rounded-2xl p-0 shadow-lift">
        <div className="flex items-center gap-3 p-4">
          <MemberAvatar name={user.displayName} className="size-11" />
          <div className="flex min-w-0 flex-col">
            <p className="truncate font-serif text-lg font-semibold text-primary">{displayName}</p>
            <p className="truncate text-sm text-muted-foreground">{email}</p>
          </div>
        </div>
        {isDemo && (
          <p className="mx-4 mb-3 rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-secondary-foreground">
            Sample trip data is shown here. Your account session is separate from the demo data.
          </p>
        )}
        <div className="flex flex-col border-t border-border p-2">
          <Link
            href={navHref('profile', scenario)}
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground hover:bg-muted"
          >
            <CircleUserRound className="size-4 text-muted-foreground" aria-hidden="true" />
            Profile &amp; account
          </Link>
          <Link
            href="/"
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground hover:bg-muted"
          >
            <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
            Visit public site
          </Link>
          <button
            type="button"
            disabled={!authUser || authLoading}
            onClick={handleSignOut}
            className="flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:text-muted-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span className="flex flex-col">
              Sign out
              {!authUser && <span className="text-xs font-normal">Sign in to enable account actions</span>}
            </span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
