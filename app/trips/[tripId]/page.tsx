import type { Metadata } from 'next'

import { TripWorkspacePreview } from '@/components/trips/workspace/trip-workspace-preview'

export const metadata: Metadata = {
  title: 'Trip workspace — TripSplit',
  robots: { index: false, follow: false },
}

export default async function TripWorkspacePage({
  params,
}: {
  params: Promise<{ tripId: string }>
}) {
  const { tripId } = await params
  return <TripWorkspacePreview tripId={tripId} />
}
