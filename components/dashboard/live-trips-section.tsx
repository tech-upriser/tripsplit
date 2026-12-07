'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, LoaderCircle } from 'lucide-react'
import { collection, onSnapshot, query, where, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { JourneysSection } from '@/components/dashboard/journeys-section'
import { getFirestoreDb } from '@/lib/firebase/client'
import { sortTrips, toTripCardView } from '@/lib/dashboard/trips'
import type { TripSummary } from '@/lib/types/dashboard'

function isTripSummary(value: unknown): value is TripSummary {
  if (!value || typeof value !== 'object') return false
  const trip = value as Partial<TripSummary>
  return (
    typeof trip.name === 'string' &&
    typeof trip.destination === 'string' &&
    typeof trip.startDate === 'string' &&
    typeof trip.endDate === 'string' &&
    Array.isArray(trip.route) &&
    trip.route.every((stop) => typeof stop === 'string')
  )
}

export function LiveTripsSection({
  today,
  justCreated = false,
}: {
  today: string
  justCreated?: boolean
}) {
  const { authUser, userProfile, authLoading } = useAuthDialog()
  const [trips, setTrips] = useState<TripSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!authUser) {
      setTrips([])
      setLoading(false)
      return
    }

    const currentUser = authUser
    const resolvedName = userProfile?.displayName || currentUser.displayName || 'You'
    const db = getFirestoreDb()
    if (!db) {
      setError('Trips are temporarily unavailable. Please try again shortly.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    const tripsCollection = collection(db, 'trips')
    const ownTripsQuery = query(tripsCollection, where('createdBy', '==', currentUser.uid))
    const memberTripsQuery = query(tripsCollection, where('memberIds', 'array-contains', currentUser.uid))
    const ownRecords = new Map<string, TripSummary>()
    const memberRecords = new Map<string, TripSummary>()

    function mergeRecords() {
      const merged = new Map([...ownRecords, ...memberRecords])
      setTrips(sortTrips([...merged.values()], today))
      setLoading(false)
    }

    function toTripSummary(tripDoc: QueryDocumentSnapshot<DocumentData>): TripSummary | null {
      const data = tripDoc.data()
      const route = Array.isArray(data.route) ? data.route : []
      if (
        typeof data.name !== 'string' ||
        typeof data.destination !== 'string' ||
        typeof data.startDate !== 'string' ||
        typeof data.endDate !== 'string' ||
        !route.every((stop: unknown) => typeof stop === 'string')
      ) return null

      return {
        id: tripDoc.id,
        name: data.name,
        destination: data.destination,
        startDate: data.startDate,
        endDate: data.endDate,
        route,
        cover:
          data.cover && typeof data.cover.src === 'string' && typeof data.cover.alt === 'string'
            ? data.cover
            : {
                src: '/images/udaipur-lake.png',
                alt: `${data.destination} travel cover`,
              },
        members: [{
          userId: currentUser.uid,
          name: resolvedName,
        }],
        memberCount: typeof data.memberCount === 'number' ? data.memberCount : 1,
        itineraryStatus: data.itineraryStatus === 'confirmed' ? 'confirmed' : 'draft',
      }
    }

    const unsubscribeOwner = onSnapshot(
      ownTripsQuery,
      (snapshot) => {
        ownRecords.clear()
        for (const tripDoc of snapshot.docs) {
          const trip = toTripSummary(tripDoc)
          if (trip) ownRecords.set(trip.id, trip)
        }
        mergeRecords()
      },
      (snapshotError) => {
        console.error('Could not load owner-created TripSplit trips.', snapshotError)
        setError('We couldn’t load your trips right now. Please refresh and try again.')
        setLoading(false)
      },
    )

    const unsubscribeMember = onSnapshot(
      memberTripsQuery,
      (snapshot) => {
        memberRecords.clear()
        for (const tripDoc of snapshot.docs) {
          const trip = toTripSummary(tripDoc)
          if (trip) memberRecords.set(trip.id, trip)
        }
        mergeRecords()
      },
      (snapshotError) => {
        console.error('Could not load joined TripSplit trips.', snapshotError)
        setError('We couldn’t load trips you’ve joined right now. Please refresh and try again.')
        setLoading(false)
      },
    )

    return () => {
      unsubscribeOwner()
      unsubscribeMember()
    }
  }, [authUser, userProfile?.displayName, authLoading, today])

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
