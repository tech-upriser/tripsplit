import type { Metadata } from 'next'

import { SectionNavProvider } from '@/components/app-shell/section-nav-provider'
import { LiveTripWorkspace } from '@/components/trips/workspace/live-trip-workspace'
import { TripWorkspaceShell } from '@/components/trips/workspace/trip-workspace-shell'

export const metadata: Metadata = {
  title: 'Trip workspace — TripSplit',
  robots: { index: false, follow: false },
}

export default async function TripWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const [{ tripId }, { tab }] = await Promise.all([params, searchParams])

  if (!tripId.startsWith('demo-')) {
    return (
      <SectionNavProvider>
        <LiveTripWorkspace tripId={tripId} initialTab={tab} />
      </SectionNavProvider>
    )
  }

  return <TripWorkspaceShell tripId={tripId} initialTab={tab} />
}
