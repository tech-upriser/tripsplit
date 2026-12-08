import { ArrowUpRight, CalendarDays, Users } from 'lucide-react'
import { TripCoverImage } from '@/components/shared/trip-cover-image'
import Link from 'next/link'

import { RouteLine } from '@/components/dashboard/route-line'
import { TripStatusBadge } from '@/components/dashboard/trip-status-badge'
import { MemberAvatarStack } from '@/components/shared/member-avatar'
import { buttonVariants } from '@/components/ui/button'
import type { TripCardView } from '@/lib/dashboard/trips'
import { cn } from '@/lib/utils'

function eyebrowFor(trip: TripCardView) {
  if (trip.phase === 'in-progress') return 'You’re on the road'
  if (trip.phase === 'planning') {
    if (trip.startsInDays === 1) return 'Still being planned · Leaving tomorrow'
    if (typeof trip.startsInDays === 'number' && trip.startsInDays > 1) {
      return `Still being planned · Leaving in ${trip.startsInDays} days`
    }
    return 'Still being planned'
  }
  if (trip.startsInDays === 1) return 'Upcoming · Leaving tomorrow'
  if (typeof trip.startsInDays === 'number' && trip.startsInDays > 1) {
    return `Upcoming · Leaving in ${trip.startsInDays} days`
  }
  return 'Upcoming trip'
}

export function FeaturedJourney({
  trip,
  priority = true,
}: {
  trip: TripCardView
  priority?: boolean
}) {
  const headingId = `featured-title-${trip.id}`

  return (
    <section aria-labelledby={headingId}>
      <article className="group relative isolate flex min-h-[32rem] flex-col justify-end overflow-hidden rounded-[2rem] bg-forest text-ivory shadow-lift sm:min-h-[30rem]">
        <TripCoverImage
          src={trip.cover.src}
          alt={trip.cover.alt}
          fill
          priority={priority}
          sizes="(min-width: 1280px) 720px, (min-width: 1024px) 70vw, 100vw"
          className="-z-10 object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-forest via-forest/75 to-forest/5" />

        <div className="flex flex-col gap-5 p-6 sm:p-9">
          <div className="flex flex-wrap items-center gap-3">
            <TripStatusBadge phase={trip.phase} />
            <p className="eyebrow text-ivory/80">{eyebrowFor(trip)}</p>
          </div>

          <div className="flex flex-col gap-2">
            <h2 id={headingId} className="font-serif text-4xl leading-tight font-semibold text-balance sm:text-5xl">
              {trip.name}
            </h2>
            {trip.route.length > 0 && (
              <RouteLine stops={trip.route} tone="inverse" className="text-sm text-ivory/90 sm:text-base" />
            )}
          </div>

          <dl className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ivory/90">
            <div className="flex items-center gap-2">
              <dt className="sr-only">Dates</dt>
              <CalendarDays className="size-4" aria-hidden="true" />
              <dd>{trip.dateLabel}</dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="sr-only">Travellers</dt>
              <Users className="size-4" aria-hidden="true" />
              <dd>
                {trip.travellerCount} {trip.travellerCount === 1 ? 'traveller' : 'travellers'}
              </dd>
            </div>
            {trip.memberNames.length > 0 && (
              <MemberAvatarStack
                names={trip.memberNames}
                avatarClassName="size-8 ring-forest"
              />
            )}
          </dl>

          {trip.progress && <TripProgress {...trip.progress} />}

          <Link
            href={trip.href}
            className={cn(
              buttonVariants({ variant: 'inverse', size: 'touch' }),
              'w-full after:absolute after:inset-0 after:rounded-[2rem] sm:w-fit',
            )}
          >
            Open trip
            <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </div>
      </article>
    </section>
  )
}

function TripProgress({ day, totalDays }: { day: number; totalDays: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline justify-between text-sm">
        <span className="font-serif text-lg italic">
          Day {day} of {totalDays}
        </span>
        <span className="text-ivory/75">
          {totalDays - day === 0 ? 'Last day' : `${totalDays - day} to go`}
        </span>
      </p>
      <ol
        aria-label={`Day ${day} of ${totalDays}`}
        className={cn('flex', totalDays > 21 ? 'gap-0.5' : 'gap-1.5')}
      >
        {Array.from({ length: totalDays }, (_, index) => (
          <li
            key={index}
            aria-hidden="true"
            className={cn(
              'h-1.5 flex-1 rounded-full',
              index < day - 1 ? 'bg-ivory' : index === day - 1 ? 'bg-coral' : 'bg-ivory/25',
            )}
          />
        ))}
      </ol>
    </div>
  )
}
