import type { Metadata } from 'next'

import { CreateTripWizard } from '@/components/trips/new/create-trip-wizard'
import { buildDashboardView, getDashboardData } from '@/lib/data/dashboard-repository'

export const metadata: Metadata = {
  title: 'Create a trip — TripSplit',
  description: 'Name your trip, map your stops, and invite your travel companions.',
  robots: { index: false, follow: false },
}

export default async function NewTripPage() {
  const now = new Date()
  const view = buildDashboardView(await getDashboardData('trips', now), now)

  return <CreateTripWizard creator={view.user} isDemo={view.source === 'demo'} />
}
