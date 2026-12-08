'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, LoaderCircle } from 'lucide-react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { JourneysSection } from '@/components/dashboard/journeys-section'
import { createFirestoreTripsSource, subscribeToLiveTrips } from '@/lib/dashboard/live-trips-state'
import { toTripCardView } from '@/lib/dashboard/trips'
import { getFirestoreDb } from '@/lib/firebase/client'
import type { TripSummary } from '@/lib/types/dashboard'

export function LiveTripsSection({
  today,
  justCreated = false,
}: {
  today: string
  justCreated?: boolean
}) {
  const { authUser, userProfile, authLoading } = useAuthDialog()
  const uid = authUser?.uid ?? null
  const displayNameRef = useRef('You')
  displayNameRef.current = userProfile?.displayName || authUser?.displayName || 'You'
  const [trips, setTrips] = useState<TripSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!uid) {
      setTrips([])
      setError('')
      setLoading(false)
      return
    }

    const db = getFirestoreDb()
    if (!db) {
      setTrips([])
      setError('Trips are temporarily unavailable. Please try again shortly.')
      setLoading(false)
      return
    }

    setTrips([])
    setLoading(true)
    setError('')

    return subscribeToLiveTrips({
      source: createFirestoreTripsSource(db),
      uid,
      resolvedName: displayNameRef.current,
      today,
      onChange(next) {
        setTrips(next.trips)
        setError(next.error)
        setLoading(next.loading)
      },
    })
  }, [uid, authLoading, today])

  if (authLoading || loading) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-5 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Loading your journeys…
      </section>
    )
  }

  if (!authUser) return null

  return (
    <section className="flex flex-col gap-4">
      {justCreated && trips.length > 0 && (
        <p role="status" className="rounded-2xl border border-primary/20 bg-secondary/60 px-4 py-3 text-sm font-medium text-primary">
          Your trip is ready.
        </p>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {trips.length > 0 ? (
        <JourneysSection
          journeys={trips.map((trip) => toTripCardView(trip, today))}
          headingAs="h1"
        />
      ) : (
        !error && (
          <div className="rounded-[1.75rem] border border-dashed border-border bg-card px-5 py-8 text-center">
            <p className="font-serif text-xl font-semibold text-primary">No trips yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Create a trip or join one with an invite code to get started.</p>
          </div>
        )
      )}
    </section>
  )
}
