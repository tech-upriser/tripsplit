'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, LoaderCircle } from 'lucide-react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'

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
  const { authUser, authLoading } = useAuthDialog()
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

    const db = getFirestoreDb()
    if (!db) {
      setError('Firebase is not configured in this browser.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    const ownTripsQuery = query(collection(db, 'trips'), where('memberIds', 'array-contains', authUser.uid))

    return onSnapshot(
      ownTripsQuery,
      (snapshot) => {
        const records = snapshot.docs
          .map((tripDoc) => {
            const data = tripDoc.data()
            const candidate = {
              id: tripDoc.id,
              name: data.name,
              destination: data.destination,
              startDate: data.startDate,
              endDate: data.endDate,
              route: data.route,
              cover:
                data.cover && typeof data.cover.src === 'string' && typeof data.cover.alt === 'string'
                  ? data.cover
                  : {
                      src: '/images/udaipur-lake.png',
                      alt: `${typeof data.destination === 'string' ? data.destination : 'Trip'} travel cover`,
                    },
              members: [
                {
                  userId: authUser.uid,
                  name: typeof data.createdByName === 'string' ? data.createdByName : authUser.displayName || 'You',
                },
              ],
              itineraryStatus: data.itineraryStatus === 'confirmed' ? 'confirmed' : 'draft',
            }
            return isTripSummary(candidate) ? candidate : null
          })
          .filter((trip): trip is TripSummary => trip !== null)

        setTrips(sortTrips(records, today))
        setLoading(false)
      },
      (snapshotError) => {
        console.error('Could not load TripSplit trips from Firestore.', snapshotError)
        setError(
          snapshotError.code === 'permission-denied'
            ? 'Firestore denied access to your trips. Deploy the latest firestore.rules file and sign in again.'
            : 'Your saved trips could not be loaded. Check your connection and try again.',
        )
        setLoading(false)
      },
    )
  }, [authUser, authLoading, today])

  if (authLoading || loading) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-5 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Loading your saved trips…
      </section>
    )
  }

  if (!authUser) return null

  return (
    <section className="flex flex-col gap-4">
      {justCreated && trips.length > 0 && (
        <p role="status" className="rounded-2xl border border-primary/20 bg-secondary/60 px-4 py-3 text-sm font-medium text-primary">
          Your trip has been saved to your account.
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
            <p className="font-serif text-xl font-semibold text-primary">Your saved trips will appear here.</p>
            <p className="mt-1 text-sm text-muted-foreground">Create a trip to start your real travel journal.</p>
          </div>
        )
      )}
    </section>
  )
}
