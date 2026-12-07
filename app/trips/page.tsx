import type { Metadata } from 'next'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { LocalDemoJourneys } from '@/components/dashboard/local-demo-journeys'
import { LiveTripsSection } from '@/components/dashboard/live-trips-section'
import { buildDashboardView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
import { toDateKey } from '@/lib/dashboard/dates'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Your journeys — TripSplit',
  description: 'Every trip you are part of, from the next departure to past memories.',
  robots: { index: false, follow: false },
}

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; join?: string; created?: string }>
}) {
  const { preview, join, created } = await searchParams
  const scenario: DemoScenario = preview === 'first-time' ? 'first-time' : 'trips'
  const inviteCode = join && !validateInviteCode(join) ? normalizeInviteCode(join) : undefined

  const now = new Date()
  const view = buildDashboardView(await getDashboardData(scenario, now), now)

  return (
    <DashboardShell view={view} scenario={scenario} basePath="/trips" inviteCode={inviteCode}>
      <LiveTripsSection today={toDateKey(now)} justCreated={created === '1'} />
      <LocalDemoJourneys initialJourneys={view.allJourneys} today={toDateKey(now)} />
    </DashboardShell>
  )
}
