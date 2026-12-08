import { ArrowRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { navHref } from '@/components/app-shell/nav-items'
import { BalancesSummary } from '@/components/dashboard/balances-summary'
import { DemoDataBanner } from '@/components/dashboard/demo-data-banner'
import { FeaturedJourney } from '@/components/dashboard/featured-journey'
import { FirstTripEmptyState } from '@/components/dashboard/first-trip-empty-state'
import { LiveHomeDashboard } from '@/components/dashboard/live-home-dashboard'
import { Welcome } from '@/components/dashboard/welcome'
import { toDateKey } from '@/lib/dashboard/dates'
import {
  buildDashboardView,
  buildLiveShellView,
  getDashboardData,
  type DemoScenario,
} from '@/lib/data/dashboard-repository'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Home — TripSplit',
  description: 'Your trips, your travel companions and what’s left to settle.',
  robots: { index: false, follow: false },
}

export default async function HomeDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; join?: string; resume?: string }>
}) {
  const { preview, join, resume } = await searchParams
  const inviteCode = join && !validateInviteCode(join) ? normalizeInviteCode(join) : undefined
  const now = new Date()

  // Demo fixtures are rendered only when an explicit preview mode is selected.
  if (preview === 'trips' || preview === 'first-time') {
    const scenario: DemoScenario = preview
    const view = buildDashboardView(await getDashboardData(scenario, now), now)
    const tripsHref = navHref('trips', scenario)

    return (
      <DashboardShell view={view} scenario={scenario} basePath="/home" inviteCode={inviteCode} inviteResumeToken={resume}>
        <div className="flex max-w-4xl flex-col gap-10">
          <DemoDataBanner scenario={scenario} basePath="/home" />
          <Welcome firstName={view.user.firstName} />
          {view.hasTrips ? (
            <div className="flex flex-col gap-4">
              {view.featured && <FeaturedJourney trip={view.featured} />}
              {view.allJourneys.length > 0 && (
                <div className="flex items-center justify-between px-1 pt-1">
                  <p className="text-sm text-muted-foreground">
                    {view.allJourneys.length} {view.allJourneys.length === 1 ? 'trip' : 'trips'} in your journal
                  </p>
                  <Link
                    href={tripsHref}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    View all journeys
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <FirstTripEmptyState />
          )}
          {view.hasTrips && <BalancesSummary balances={view.balances} />}
        </div>
      </DashboardShell>
    )
  }

  const liveShellView = buildLiveShellView(now)

  return (
    <DashboardShell view={liveShellView} scenario="trips" basePath="/home" inviteCode={inviteCode} inviteResumeToken={resume}>
      <LiveHomeDashboard initialToday={toDateKey(now)} />
    </DashboardShell>
  )
}
