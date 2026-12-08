import Link from 'next/link'

import { navHref } from '@/components/app-shell/nav-items'
import { NotificationsMenu } from '@/components/app-shell/notifications-menu'
import { ProfileMenu } from '@/components/app-shell/profile-menu'
import { Logo } from '@/components/brand/logo'
import { TodayDateLabel } from '@/components/app-shell/today-date-label'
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
        <TodayDateLabel fallback={todayLabel} />
        <div className="flex items-center gap-1 sm:gap-2">
          <NotificationsMenu items={notifications} scenario={scenario} />
          <ProfileMenu user={user} isDemo={isDemo} scenario={scenario} triggerClassName="rounded-full p-1" />
        </div>
      </div>
    </header>
  )
}
