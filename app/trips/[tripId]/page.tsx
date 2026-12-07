import type { Metadata } from 'next'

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
  return <TripWorkspaceShell tripId={tripId} initialTab={tab} />
}
