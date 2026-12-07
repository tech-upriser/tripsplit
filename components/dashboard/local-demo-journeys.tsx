'use client'

import { useEffect, useState } from 'react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { FirstTripEmptyState } from '@/components/dashboard/first-trip-empty-state'
import { JourneysSection } from '@/components/dashboard/journeys-section'
import { sortTrips, toTripCardView, type TripCardView } from '@/lib/dashboard/trips'
import { listStoredDemoTrips } from '@/lib/demo/trip-storage'
import type { TripSummary } from '@/lib/types/dashboard'

export function LocalDemoJourneys({
  initialJourneys,
  today,
}: {
  initialJourneys: TripCardView[]
  today: string
}) {
  const { authUser, authLoading } = useAuthDialog()
  const [localJourneys, setLocalJourneys] = useState<TripCardView[]>([])

  useEffect(() => {
    const refresh = () => {
      const trips: TripSummary[] = listStoredDemoTrips().map((record) => ({
        id: record.id,
        name: record.trip.name,
        destination: record.trip.destination,
        startDate: record.trip.startDate,
        endDate: record.trip.endDate,
        route: [...record.trip.stops]
          .sort((a, b) => a.order - b.order)
          .map((stop) => stop.name),
        cover: record.trip.cover ?? {
          src: '/images/udaipur-lake.png',
          alt: `${record.trip.destination} travel cover`,
        },
        members: record.members.map((member) => ({
          userId: member.id,
          name: member.name,
        })),
        itineraryStatus: 'draft',
      }))

      setLocalJourneys(sortTrips(trips, today).map((trip) => toTripCardView(trip, today)))
    }

    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [today])

  if (authLoading || authUser) return null

  const localIds = new Set(localJourneys.map((trip) => trip.id))
  const journeys = [...localJourneys, ...initialJourneys.filter((trip) => !localIds.has(trip.id))]

  return journeys.length > 0 ? (
    <JourneysSection journeys={journeys} headingAs="h1" />
  ) : (
    <FirstTripEmptyState />
  )
}
