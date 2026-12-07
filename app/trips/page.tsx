import type { Metadata } from 'next'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { FirstTripEmptyState } from '@/components/dashboard/first-trip-empty-state'
import { JourneysSection } from '@/components/dashboard/journeys-section'
import { buildDashboardView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Your journeys — TripSplit',
  description: 'Every trip you are part of, from the next departure to past memories.',
  robots: { index: false, follow: false },
}

export default async function TripsPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; join?: string }>
}) {
  const { preview, join } = await searchParams
  const scenario: DemoScenario = preview === 'first-time' ? 'first-time' : 'trips'
  const inviteCode = join && !validateInviteCode(join) ? normalizeInviteCode(join) : undefined

  const now = new Date()
  const view = buildDashboardView(await getDashboardData(scenario, now), now)

  return (
    <DashboardShell view={view} scenario={scenario} basePath="/trips" inviteCode={inviteCode}>
      {view.hasTrips ? <JourneysSection journeys={view.allJourneys} headingAs="h1" /> : <FirstTripEmptyState />}
    </DashboardShell>
  )
}
