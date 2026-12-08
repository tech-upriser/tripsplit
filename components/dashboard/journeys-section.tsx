'use client'

import { TripCoverImage } from '@/components/shared/trip-cover-image'
import Link from 'next/link'
import { useState } from 'react'

import { TripStatusBadge } from '@/components/dashboard/trip-status-badge'
import { JOURNEY_FILTERS, matchesFilter, type JourneyFilter, type TripCardView } from '@/lib/dashboard/trips'
import { cn } from '@/lib/utils'

const EMPTY_FILTER_COPY: Record<JourneyFilter, string> = {
  all: 'Your featured journey is your only trip so far.',
  upcoming: 'Nothing else on the horizon yet — time to plan the next one?',
  'in-progress': 'No other trips are underway right now.',
  past: 'No finished trips yet. Your first memories are still ahead.',
}

export function JourneysSection({
  journeys,
  featured,
  headingAs = 'h2',
}: {
  journeys: TripCardView[]
  featured?: TripCardView
  headingAs?: 'h1' | 'h2'
}) {
  const [filter, setFilter] = useState<JourneyFilter>('all')
  const visible = journeys.filter((trip) => matchesFilter(trip.phase, filter))
  const featuredMatches = featured && filter !== 'all' && matchesFilter(featured.phase, filter)
  const Heading = headingAs

  return (
    <section id="journeys" aria-labelledby="journeys-title" className="flex scroll-mt-24 flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Heading
          id="journeys-title"
          className={cn(
            'font-serif font-semibold text-primary',
            headingAs === 'h1' ? 'text-4xl tracking-tight sm:text-5xl' : 'text-3xl',
          )}
        >
          Your journeys
        </Heading>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          Every trip you&apos;re part of, from the next departure to the ones you&apos;ll retell for years.
        </p>
      </div>

      <div
        role="group"
        aria-label="Filter journeys"
        className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0"
      >
        {JOURNEY_FILTERS.map((option) => {
          const count = journeys.filter((trip) => matchesFilter(trip.phase, option.value)).length
          const selected = filter === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilter(option.value)}
              className={cn(
                'flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                selected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/40',
              )}
            >
              {option.label}
              <span className={cn('text-xs tabular-nums', selected ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                {count}
              </span>
            </button>
          )
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {visible.length} {visible.length === 1 ? 'trip' : 'trips'} shown
      </p>

      {visible.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5">
          {visible.map((trip) => (
            <li key={trip.id}>
              <JourneyCard trip={trip} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-sm leading-relaxed text-muted-foreground">
          {featuredMatches ? `${featured.name} is featured above. ` : ''}
          {EMPTY_FILTER_COPY[filter]}
        </p>
      )}
    </section>
  )
}

export function JourneyCard({ trip }: { trip: TripCardView }) {
  const stopsBetween = trip.route.length - 2
  const hasEndpoints = trip.route.length >= 2
  return (
    <Link
      href={trip.href}
      className="group flex h-full gap-4 rounded-3xl border border-border bg-card p-3 shadow-soft transition-shadow outline-none hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/40 sm:flex-col sm:gap-0 sm:p-0"
    >
      <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl sm:aspect-[4/3] sm:size-auto sm:w-full sm:rounded-b-none sm:rounded-t-3xl">
        <TripCoverImage
          src={trip.cover.src}
          alt={trip.cover.alt}
          fill
          sizes="(min-width: 640px) 360px, 96px"
          className={cn(
            'object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none',
            trip.phase === 'completed' && 'saturate-[0.7]',
          )}
        />
        <TripStatusBadge phase={trip.phase} className="absolute top-3 left-3 hidden shadow-soft sm:inline-flex" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 sm:gap-2 sm:p-5">
        <TripStatusBadge phase={trip.phase} className="sm:hidden" />
        <h3 className="truncate font-serif text-lg leading-snug font-semibold text-primary sm:text-xl">
          {trip.name}
        </h3>
        <p className="truncate text-sm text-foreground">
          {hasEndpoints ? (
            <>
              {trip.route[0]} → {trip.route[trip.route.length - 1]}
              {stopsBetween > 0 && (
                <span className="text-muted-foreground">
                  {' '}· {stopsBetween} {stopsBetween === 1 ? 'stop' : 'stops'} between
                </span>
              )}
            </>
          ) : (
            trip.route[0] || trip.destination
          )}
        </p>
        <p className="text-sm text-muted-foreground">
          {trip.dateLabel} · {trip.travellerCount} {trip.travellerCount === 1 ? 'traveller' : 'travellers'}
        </p>
      </div>
    </Link>
  )
}
