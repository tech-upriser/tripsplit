import type { Metadata } from 'next'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { ActivityTimeline } from '@/components/dashboard/activity-timeline'
import { LiveActivityDashboard } from '@/components/dashboard/live-activity-dashboard'
import { buildDashboardView, buildLiveShellView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
import { toDateKey } from '@/lib/dashboard/dates'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Activity — TripSplit',
  description: 'What your travel companions have been up to across your trips.',
  robots: { index: false, follow: false },
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; join?: string }>
}) {
  const { preview, join } = await searchParams
  const scenario: DemoScenario = preview === 'first-time' ? 'first-time' : 'trips'
  const inviteCode = join && !validateInviteCode(join) ? normalizeInviteCode(join) : undefined
  const now = new Date()

  // Demo activity is available only in an explicitly selected preview mode.
  if (preview === 'trips' || preview === 'first-time') {
    const view = buildDashboardView(await getDashboardData(scenario, now), now)
    return (
      <DashboardShell view={view} scenario={scenario} basePath="/activity" inviteCode={inviteCode}>
        <div className="max-w-3xl">
          <ActivityTimeline groups={view.activity} headingAs="h1" />
        </div>
      </DashboardShell>
    )
  }

  return (
    <DashboardShell view={buildLiveShellView(now)} scenario="trips" basePath="/activity" inviteCode={inviteCode}>
      <div className="max-w-3xl">
        <LiveActivityDashboard initialToday={toDateKey(now)} />
      </div>
    </DashboardShell>
  )
}
