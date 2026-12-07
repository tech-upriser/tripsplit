import type { Metadata } from 'next'

import { ComingNext } from '@/components/shared/coming-next'

export const metadata: Metadata = { title: 'Trip — TripSplit', robots: { index: false } }

export default function TripWorkspacePage() {
  return (
    <ComingNext
      eyebrow="Trip workspace"
      title="This trip’s workspace is coming next."
      description="Itinerary, expenses, members and settlements will live here. For now, head back to your journeys."
    />
  )
}
