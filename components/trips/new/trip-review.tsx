'use client'

import {
  CalendarDays,
  Check,
  Coins,
  Loader2,
  MapPin,
  Pencil,
  Users,
} from 'lucide-react'
import { TripCoverImage } from '@/components/shared/trip-cover-image'

import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { formatDateRange, toDateKey } from '@/lib/dashboard/dates'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { PublicUserProfile } from '@/lib/types/invitation'
import type { CreateTripDraft } from '@/lib/types/trip'

interface TripReviewProps {
  draft: CreateTripDraft
  creator: DashboardUser
  isDemo: boolean
  submitting: boolean
  selectedInvitees: PublicUserProfile[]
  submitError?: string
  onEditStep: (step: 1 | 2 | 3) => void
  onSubmit: () => void
}

export function TripReview({
  draft,
  creator,
  isDemo,
  submitting,
  selectedInvitees,
  submitError,
  onEditStep,
  onSubmit,
}: TripReviewProps) {
  const today = toDateKey(new Date())
  const dateLabel =
    draft.startDate && draft.endDate ? formatDateRange(draft.startDate, draft.endDate, today) : 'Dates not set'

  const plannedInvites = draft.skipInvites ? [] : draft.invites

  return (
    <section aria-labelledby="review-title" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-coral-ink">Final review</p>
        <h1 id="review-title" className="font-serif text-3xl leading-tight font-semibold text-primary sm:text-4xl">
          Ready to open your trip journal?
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Double-check your route, dates, and companions. Everything can still be adjusted once the trip is created.
        </p>
      </div>

      <article className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
        {draft.cover && (
          <div className="relative h-44 sm:h-52">
            <TripCoverImage
              src={draft.cover.src}
              alt={draft.cover.alt}
              fill
              sizes="(min-width: 1024px) 720px, 100vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-forest/85 via-forest/30 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 sm:p-6">
              <p className="font-serif text-3xl font-semibold text-ivory sm:text-4xl">{draft.name}</p>
              <p className="text-sm text-ivory/85">
                {draft.origin} → {draft.destination}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col divide-y divide-border p-5 sm:p-6">
          <div className="flex flex-col gap-3 pb-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow text-muted-foreground">The basics</h2>
              <button
                type="button"
                onClick={() => onEditStep(1)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted"
              >
                <Pencil className="size-3" aria-hidden="true" />
                Edit
              </button>
            </div>

            {!draft.cover && (
              <p className="font-serif text-2xl font-semibold text-primary">{draft.name}</p>
            )}

            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div className="flex items-center gap-2 text-foreground">
                <MapPin className="size-4 shrink-0 text-coral-ink" aria-hidden="true" />
                <div>
                  <dt className="sr-only">Route endpoints</dt>
                  <dd className="font-medium">
                    {draft.origin} → {draft.destination}
                  </dd>
                </div>
              </div>
              <div className="flex items-center gap-2 text-foreground">
                <CalendarDays className="size-4 shrink-0 text-coral-ink" aria-hidden="true" />
                <div>
                  <dt className="sr-only">Travel dates</dt>
                  <dd className="font-medium">{dateLabel}</dd>
                </div>
              </div>
              <div className="flex items-center gap-2 text-foreground">
                <Coins className="size-4 shrink-0 text-coral-ink" aria-hidden="true" />
                <div>
                  <dt className="sr-only">Base currency</dt>
                  <dd className="font-medium">{draft.baseCurrency}</dd>
                </div>
              </div>
            </dl>

            {draft.description.trim() && (
              <p className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-sm leading-relaxed text-muted-foreground">
                {draft.description.trim()}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-4 py-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow text-muted-foreground">
                Route ({draft.stops.length} {draft.stops.length === 1 ? 'stop' : 'stops'})
              </h2>
              <button
                type="button"
                onClick={() => onEditStep(2)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted"
              >
                <Pencil className="size-3" aria-hidden="true" />
                Edit
              </button>
            </div>

            <ol className="flex flex-col gap-3">
              {draft.stops.map((stop, index) => {
                const segment = draft.segments[index]
                const modeInfo = segment ? TRAVEL_MODES[segment.mode] : null
                const ModeIcon = modeInfo?.icon

                return (
                  <li key={stop.id} className="flex flex-col gap-1.5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground">{stop.name}</p>
                        {(stop.arrivalAt || stop.departureAt || stop.stayDuration || stop.notes) && (
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {[
                              stop.arrivalAt ? `Arrives ${stop.arrivalAt.replace('T', ' ')}` : '',
                              stop.departureAt ? `Departs ${stop.departureAt.replace('T', ' ')}` : '',
                              stop.stayDuration ? `Stay: ${stop.stayDuration}` : '',
                              stop.notes ?? '',
                            ].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {modeInfo && ModeIcon && (
                      <div className="ml-3 flex items-center gap-2 border-l border-border pl-5 py-1 text-xs text-muted-foreground">
                        <ModeIcon className="size-3.5 text-coral-ink" aria-hidden="true" />
                        <span>{modeInfo.label}</span>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="flex flex-col gap-3 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow flex items-center gap-1.5 text-muted-foreground">
                <Users className="size-3.5" aria-hidden="true" />
                Planned members
              </h2>
              <button
                type="button"
                onClick={() => onEditStep(3)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted"
              >
                <Pencil className="size-3" aria-hidden="true" />
                Edit
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background py-1 pr-3 pl-1 text-sm font-medium text-foreground">
                <MemberAvatar name={creator.displayName} className="size-6 text-[10px]" />
                {creator.displayName}
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary">
                  Admin
                </span>
              </span>

              {selectedInvitees.map((invitee) => (
                <span
                  key={invitee.uid}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background py-1 pr-3 pl-1 text-sm font-medium text-foreground"
                >
                  <MemberAvatar name={invitee.displayName} className="size-6 text-[10px]" />
                  <span>{invitee.displayName}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{invitee.tripSplitId}</span>
                </span>
              ))}

              {plannedInvites.map((invite) => (
                <span
                  key={invite.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground"
                >
                  {invite.email}
                </span>
              ))}
            </div>

            {plannedInvites.length === 0 && selectedInvitees.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Starting solo for now — you can invite friends anytime from the trip workspace.
              </p>
            )}
          </div>
        </div>
      </article>

      {submitError && (
        <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {submitError}
        </p>
      )}

      <div className="hidden lg:flex lg:justify-end">
        <Button type="button" size="xl" disabled={submitting} onClick={onSubmit} className="min-w-56">
          {submitting ? (
            <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />
          ) : (
            <Check data-icon="inline-start" aria-hidden="true" />
          )}
          {submitting ? 'Creating trip…' : 'Create my trip'}
        </Button>
      </div>
    </section>
  )
}
