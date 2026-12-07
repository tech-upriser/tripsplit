import Link from 'next/link'

import { navHref } from '@/components/app-shell/nav-items'
import { NotificationsMenu } from '@/components/app-shell/notifications-menu'
import { ProfileMenu } from '@/components/app-shell/profile-menu'
import { Logo } from '@/components/brand/logo'
import { MemberAvatar } from '@/components/shared/member-avatar'
import type { ActivityItemView } from '@/lib/dashboard/activity'
import type { DemoScenario } from '@/lib/data/dashboard-repository'
import type { DashboardUser } from '@/lib/types/dashboard'

export function AppHeader({
  user,
  isDemo,
  scenario,
  todayLabel,
  notifications,
}: {
  user: DashboardUser
  isDemo: boolean
  scenario?: DemoScenario
  todayLabel: string
  notifications: ActivityItemView[]
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-5 sm:gap-4 md:px-8">
        <Link
          href={navHref('home', scenario)}
          aria-label="TripSplit home"
          className="shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40 lg:hidden"
        >
          <Logo />
        </Link>
        <p className="hidden font-serif text-lg text-primary italic lg:block">{todayLabel}</p>
        <div className="flex items-center gap-1 sm:gap-2">
          {isDemo && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/20 bg-secondary/70 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-secondary-foreground sm:text-xs">
              <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />
              Demo Preview
            </span>
          )}
          <NotificationsMenu items={notifications} scenario={scenario} />
          <ProfileMenu user={user} isDemo={isDemo} scenario={scenario} triggerClassName="rounded-full p-1">
            <MemberAvatar name={user.displayName} className="size-9" />
          </ProfileMenu>
        </div>
      </div>
    </header>
  )
}
