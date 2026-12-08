'use client'

import { CalendarDays, Coins, Users } from 'lucide-react'
import { TripCoverImage } from '@/components/shared/trip-cover-image'
import { Fragment } from 'react'

import { formatDateRange, toDateKey } from '@/lib/dashboard/dates'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import type { CreateTripDraft } from '@/lib/types/trip'

export function TripJournalPreview({ draft }: { draft: CreateTripDraft }) {
  const today = toDateKey(new Date())
  const dateLabel =
    draft.startDate && draft.endDate ? formatDateRange(draft.startDate, draft.endDate, today) : 'Dates to be chosen'
  const memberCount = 1 + (draft.skipInvites ? 0 : draft.invites.length)

  return (
    <aside aria-label="Live trip preview" className="hidden lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-3">
      <p className="eyebrow px-1 text-muted-foreground">Journal preview</p>

      <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
        <div className="relative h-40">
          {draft.cover && (
            <TripCoverImage
              src={draft.cover.src}
              alt={draft.cover.alt}
              fill
              sizes="320px"
              className="object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/35 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-5">
            <p className="truncate font-serif text-2xl font-semibold text-ivory">
              {draft.name.trim() || 'Untitled Journey'}
            </p>
            <p className="truncate text-xs text-ivory/80">
              {draft.origin.trim() || 'Origin'} → {draft.destination.trim() || 'Destination'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-5 text-sm">
          <div className="flex flex-col gap-2 text-muted-foreground">
            <p className="flex items-center gap-2">
              <CalendarDays className="size-4 text-coral-ink" aria-hidden="true" />
              <span>{dateLabel}</span>
            </p>
            <p className="flex items-center gap-2">
              <Coins className="size-4 text-coral-ink" aria-hidden="true" />
              <span>Settling in {draft.baseCurrency}</span>
            </p>
            <p className="flex items-center gap-2">
              <Users className="size-4 text-coral-ink" aria-hidden="true" />
              <span>
                {memberCount} {memberCount === 1 ? 'traveller' : 'travellers'}
              </span>
            </p>
          </div>

          <div className="border-t border-border pt-4">
            <p className="eyebrow mb-2.5 text-muted-foreground">Route</p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {draft.stops.map((stop, index) => {
                const seg = draft.segments[index]
                const ModeIcon = seg ? TRAVEL_MODES[seg.mode].icon : null
                return (
                  <Fragment key={stop.id}>
                    <span className="rounded-full border border-border bg-background px-2.5 py-1 font-medium text-foreground">
                      {stop.name.trim() || (index === 0 ? 'Origin' : index === draft.stops.length - 1 ? 'Destination' : `Stop ${index}`)}
                    </span>
                    {ModeIcon && <ModeIcon className="size-3.5 text-subtle" aria-hidden="true" />}
                  </Fragment>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
