import { JourneyCard } from '@/components/dashboard/journeys-section'
import type { TripCardView } from '@/lib/dashboard/trips'

export function UpcomingTripsSection({ trips }: { trips: TripCardView[] }) {
  if (trips.length === 0) return null

  return (
    <section
      id="upcoming-trips"
      aria-labelledby="upcoming-trips-title"
      className="flex scroll-mt-24 flex-col gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id="upcoming-trips-title" className="font-serif text-3xl font-semibold text-primary">
          Upcoming trips
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Next on the calendar and trips still taking shape.
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        {trips.map((trip) => (
          <li key={trip.id}>
            <JourneyCard trip={trip} />
          </li>
        ))}
      </ul>
    </section>
  )
}
