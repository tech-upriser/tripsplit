'use client'

import { CircleUserRound, Plus } from 'lucide-react'
import Link from 'next/link'

import { navHref, SECTION_NAV } from '@/components/app-shell/nav-items'
import { useSectionNav } from '@/components/app-shell/section-nav-provider'
import type { DemoScenario } from '@/lib/data/dashboard-repository'
import type { DashboardUser } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

const itemClass =
  'flex h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40'

export function MobileBottomNav({
  scenario,
}: {
  user: DashboardUser
  isDemo: boolean
  scenario?: DemoScenario
}) {
  const { active } = useSectionNav()
  const [homeItem, tripsItem, activityItem] = SECTION_NAV
  const profileActive = active === 'profile'

  const renderNavItem = (item: (typeof SECTION_NAV)[number]) => {
    const isActive = active === item.id
    return (
      <li key={item.id}>
        <Link
          href={navHref(item.id, scenario)}
          aria-current={isActive ? 'page' : undefined}
          className={cn(itemClass, isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
        >
          <span
            className={cn(
              'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
              isActive && 'bg-secondary',
            )}
          >
            <item.icon className="size-5" aria-hidden="true" />
          </span>
          {item.label}
        </Link>
      </li>
    )
  }

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end gap-1 px-2 py-1.5">
        {renderNavItem(homeItem)}
        {renderNavItem(tripsItem)}

        <li className="relative flex justify-center">
          {/* Semi-circular notch rising out of the bottom bar */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 left-1/2 h-8 w-16 -translate-x-1/2 rounded-t-full border-x border-t border-border bg-card"
          />
          <Link
            href="/trips/new"
            aria-label="Create a trip"
            className="relative z-10 flex h-14 w-full flex-col items-center justify-end gap-1.5 rounded-2xl pb-1 text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <span className="-mt-6 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift transition-transform hover:bg-deep-green active:scale-95">
              <Plus className="size-6" aria-hidden="true" />
            </span>
            <span className="text-[10.5px] leading-none font-medium tracking-tight whitespace-nowrap sm:text-xs">
              Create a trip
            </span>
          </Link>
        </li>

        {renderNavItem(activityItem)}

        <li>
          <Link
            href={navHref('profile', scenario)}
            aria-current={profileActive ? 'page' : undefined}
            className={cn(itemClass, profileActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
          >
            <span
              className={cn(
                'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                profileActive && 'bg-secondary',
              )}
            >
              <CircleUserRound className="size-5" aria-hidden="true" />
            </span>
            Profile
          </Link>
        </li>
      </ul>
    </nav>
  )
}
