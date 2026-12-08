'use client'

import { Plus, Ticket } from 'lucide-react'
import Link from 'next/link'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { navHref, SECTION_NAV } from '@/components/app-shell/nav-items'
import { useSectionNav } from '@/components/app-shell/section-nav-provider'
import { Logo } from '@/components/brand/logo'
import { useJoinTripDialog } from '@/components/dashboard/join-trip-dialog'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { buttonVariants } from '@/components/ui/button'
import type { DemoScenario } from '@/lib/data/dashboard-repository'
import type { DashboardUser } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

export function AppSidebar({
  user,
  isDemo = false,
  scenario,
}: {
  user: DashboardUser
  isDemo?: boolean
  scenario?: DemoScenario
}) {
  const { active } = useSectionNav()
  const { authUser, userProfile, authLoading } = useAuthDialog()
  const { openJoinTrip } = useJoinTripDialog()
  const homeHref = navHref('home', scenario)
  const profileActive = active === 'profile'
  const emailName = authUser?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim()
  const displayName =
    userProfile?.displayName ||
    authUser?.displayName ||
    emailName ||
    (isDemo ? user.displayName : authLoading ? 'Account' : 'Sign in')
  const subtitle =
    userProfile?.tripSplitId ||
    (authUser ? 'Profile & account' : isDemo ? 'Profile & account' : 'Sync your trips')

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card lg:flex">
      <div className="flex h-16 items-center px-6">
        <Link
          href={homeHref}
          aria-label="TripSplit home"
          className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <Logo />
        </Link>
      </div>

      <nav aria-label="Primary" className="flex flex-1 flex-col gap-8 px-4 pt-6">
        <ul className="flex flex-col gap-1">
          {SECTION_NAV.map((item) => {
            const isActive = active === item.id
            return (
              <li key={item.id}>
                <Link
                  href={navHref(item.id, scenario)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                    isActive ? 'bg-secondary text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <item.icon className="size-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            )
          })}
        </ul>

        <div className="flex flex-col gap-2">
          <p className="eyebrow px-3 text-muted-foreground">Start something</p>
          <Link href="/trips/new" className={cn(buttonVariants({ size: 'touch' }), 'justify-start')}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Create a trip
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openJoinTrip()}
            className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'justify-start text-primary')}
          >
            <Ticket data-icon="inline-start" aria-hidden="true" />
            Join a trip
          </button>
        </div>
      </nav>

      <div className="border-t border-border p-3">
        <Link
          href={navHref('profile', scenario)}
          aria-current={profileActive ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
            profileActive ? 'bg-secondary text-primary' : 'hover:bg-muted',
          )}
        >
          <MemberAvatar name={displayName} className="size-9" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{displayName}</span>
            <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
          </span>
        </Link>
      </div>
    </aside>
  )
}
