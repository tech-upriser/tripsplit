import { collection, onSnapshot, query, where, type Firestore } from 'firebase/firestore'

import { sortTrips } from '@/lib/dashboard/trips'
import { resolveTripCover, resolveTripRoute } from '@/lib/data/live-dashboard-repository'
import type { TripSummary } from '@/lib/types/dashboard'

export interface LiveTripSnapshotDoc {
  id: string
  data: Record<string, unknown>
}

export interface LiveTripsQueryError {
  code?: string
  message: string
}

export interface LiveTripsQuerySource {
  subscribeOwnerTrips(
    uid: string,
    onData: (docs: LiveTripSnapshotDoc[]) => void,
    onError: (error: LiveTripsQueryError) => void,
  ): () => void
  subscribeMemberTrips(
    uid: string,
    onData: (docs: LiveTripSnapshotDoc[]) => void,
    onError: (error: LiveTripsQueryError) => void,
  ): () => void
}

export interface LiveTripsState {
  trips: TripSummary[]
  loading: boolean
  ownerError: string
  memberError: string
  error: string
}

function toQueryError(error: unknown): LiveTripsQueryError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : undefined
  const message = error instanceof Error ? error.message : 'Unexpected Firestore error.'
  return { code, message }
}

export function createFirestoreTripsSource(db: Firestore): LiveTripsQuerySource {
  const tripsCollection = collection(db, 'trips')

  return {
    subscribeOwnerTrips(uid, onData, onError) {
      const ownTripsQuery = query(tripsCollection, where('createdBy', '==', uid))
      return onSnapshot(
        ownTripsQuery,
        (snapshot) => {
          onData(snapshot.docs.map((tripDoc) => ({ id: tripDoc.id, data: tripDoc.data() as Record<string, unknown> })))
        },
        (snapshotError) => {
          console.error('Could not load owner-created TripSplit trips.', snapshotError)
          onError(toQueryError(snapshotError))
        },
      )
    },

    subscribeMemberTrips(uid, onData, onError) {
      const memberTripsQuery = query(tripsCollection, where('memberIds', 'array-contains', uid))
      return onSnapshot(
        memberTripsQuery,
        (snapshot) => {
          onData(snapshot.docs.map((tripDoc) => ({ id: tripDoc.id, data: tripDoc.data() as Record<string, unknown> })))
        },
        (snapshotError) => {
          console.error('Could not load joined TripSplit trips.', snapshotError)
          onError(toQueryError(snapshotError))
        },
      )
    },
  }
}

export function mapLiveTripDoc(
  tripDoc: LiveTripSnapshotDoc,
  currentUid: string,
  resolvedName: string,
): TripSummary | null {
  const data = tripDoc.data
  if (
    typeof data.name !== 'string' ||
    typeof data.destination !== 'string' ||
    typeof data.startDate !== 'string' ||
    typeof data.endDate !== 'string'
  ) {
    return null
  }

  const rawRoute = Array.isArray(data.route) ? data.route : []
  if (!rawRoute.every((stop: unknown) => typeof stop === 'string')) return null

  const origin = typeof data.origin === 'string' ? data.origin.trim() : ''
  const destination = data.destination.trim()
  const route = resolveTripRoute([], rawRoute, origin, destination)
  const memberIds = Array.isArray(data.memberIds)
    ? data.memberIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : []
  const memberCount =
    typeof data.memberCount === 'number' && Number.isFinite(data.memberCount) && data.memberCount >= 1
      ? data.memberCount
      : Math.max(1, memberIds.length)

  return {
    id: tripDoc.id,
    name: data.name,
    origin: origin || undefined,
    destination,
    startDate: data.startDate,
    endDate: data.endDate,
    baseCurrency: typeof data.baseCurrency === 'string' ? data.baseCurrency : undefined,
    status: data.status === 'closed' ? 'closed' : 'active',
    route,
    cover: resolveTripCover(data.cover, destination, data.name),
    // LiveTripsSection queries parent trip documents without per-trip member subcollection reads;
    // keeping `members` empty ensures `toTripCardView` renders the accurate `memberCount`.
    members: [],
    memberCount,
    itineraryStatus: data.itineraryStatus === 'confirmed' ? 'confirmed' : 'draft',
  }
}

export function formatLiveTripsError(ownerError: string, memberError: string): string {
  if (ownerError && memberError) {
    return 'We couldn’t load your journeys right now. Please refresh and try again.'
  }
  return ownerError || memberError
}

export function subscribeToLiveTrips(options: {
  source: LiveTripsQuerySource
  uid: string
  resolvedName: string
  today: string
  onChange: (state: LiveTripsState) => void
}): () => void {
  const { source, uid, resolvedName, today, onChange } = options
  const ownRecords = new Map<string, TripSummary>()
  const memberRecords = new Map<string, TripSummary>()

  let cancelled = false
  let ownerSettled = false
  let memberSettled = false
  let ownerError = ''
  let memberError = ''

  function emit() {
    if (cancelled) return
    const merged = new Map<string, TripSummary>([...ownRecords, ...memberRecords])
    onChange({
      trips: sortTrips([...merged.values()], today),
      loading: !(ownerSettled && memberSettled),
      ownerError,
      memberError,
      error: formatLiveTripsError(ownerError, memberError),
    })
  }

  const unsubscribeOwner = source.subscribeOwnerTrips(
    uid,
    (docs) => {
      if (cancelled) return
      ownRecords.clear()
      for (const tripDoc of docs) {
        const mapped = mapLiveTripDoc(tripDoc, uid, resolvedName)
        if (mapped) ownRecords.set(mapped.id, mapped)
      }
      ownerError = ''
      ownerSettled = true
      emit()
    },
    (err) => {
      if (cancelled) return
      ownerError =
        err.code === 'permission-denied'
          ? 'We couldn’t load trips you created due to a permissions issue. Please refresh or check your account.'
          : 'We couldn’t load trips you created right now. Please refresh and try again.'
      ownerSettled = true
      emit()
    },
  )

  const unsubscribeMember = source.subscribeMemberTrips(
    uid,
    (docs) => {
      if (cancelled) return
      memberRecords.clear()
      for (const tripDoc of docs) {
        const mapped = mapLiveTripDoc(tripDoc, uid, resolvedName)
        if (mapped) memberRecords.set(mapped.id, mapped)
      }
      memberError = ''
      memberSettled = true
      emit()
    },
    (err) => {
      if (cancelled) return
      memberError =
        err.code === 'permission-denied'
          ? 'Some trips you’ve joined couldn’t be loaded due to Firestore permissions. Please refresh or try again shortly.'
          : 'We couldn’t load trips you’ve joined right now. Please refresh and try again.'
      memberSettled = true
      emit()
    },
  )

  return () => {
    cancelled = true
    unsubscribeOwner()
    unsubscribeMember()
  }
}
