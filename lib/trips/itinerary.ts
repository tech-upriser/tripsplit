import type { CreateTripInput, TripStop } from '@/lib/types/trip'

/** Stops in route order with sequential `order` keys. */
export function orderedStops(stops: readonly TripStop[]): TripStop[] {
  return [...stops].sort((a, b) => a.order - b.order).map((stop, order) => ({ ...stop, order }))
}

/**
 * Keeps the trip's origin/destination and the route's first/last stops in agreement.
 * The final stop never carries a mode to a next stop.
 */
export function withSyncedEndpoints(trip: CreateTripInput, origin = trip.origin, destination = trip.destination): CreateTripInput {
  const stops = orderedStops(trip.stops)
  if (stops.length === 0) {
    stops.push(
      { id: 'stop-origin', name: origin, order: 0, modeToNext: 'car' },
      { id: 'stop-destination', name: destination, order: 1 },
    )
  } else if (stops.length === 1) {
    stops[0] = { ...stops[0]!, name: origin, modeToNext: stops[0]!.modeToNext ?? 'car' }
    stops.push({ id: `${stops[0]!.id}-destination`, name: destination, order: 1 })
  } else {
    stops[0] = { ...stops[0]!, name: origin }
    stops[stops.length - 1] = { ...stops[stops.length - 1]!, name: destination }
  }
  const last = stops[stops.length - 1]!
  stops[stops.length - 1] = { ...last, modeToNext: undefined }
  return { ...trip, origin, destination, stops }
}

/** Stops whose planned arrival or departure falls outside the trip's travel dates. */
export function stopsOutsideTripDates(trip: CreateTripInput): Set<string> {
  const outside = new Set<string>()
  if (!trip.startDate || !trip.endDate) return outside
  for (const stop of trip.stops) {
    for (const value of [stop.arrivalAt, stop.departureAt]) {
      const day = value?.slice(0, 10)
      if (day && /^\d{4}-\d{2}-\d{2}$/.test(day) && (day < trip.startDate || day > trip.endDate)) {
        outside.add(stop.id)
      }
    }
  }
  return outside
}
