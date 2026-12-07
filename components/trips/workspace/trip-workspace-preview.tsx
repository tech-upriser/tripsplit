'use client'

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Car,
  Clock3,
  Coins,
  Compass,
  Info,
  MapPin,
  Users,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { Logo } from '@/components/brand/logo'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { getStoredDemoTrip, type StoredDemoTrip } from '@/lib/demo/trip-storage'
import { TRAVEL_MODES } from '@/lib/travel-modes'

function formatDate(value: string) {
  if (!value) return 'Date not set'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatDateTime(value?: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.replace('T', ' ')
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function WorkspaceLoading() {
  return (
    <main className="min-h-dvh bg-background px-5 py-8">
      <div className="mx-auto max-w-5xl animate-pulse space-y-6">
        <div className="h-8 w-32 rounded bg-muted" />
        <div className="h-64 rounded-[2rem] bg-muted" />
        <div className="h-32 rounded-2xl bg-muted" />
      </div>
    </main>
  )
}

function WorkspaceMissing() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
        <Compass className="size-7" aria-hidden="true" />
      </div>
      <p className="eyebrow text-coral-ink">Trip workspace</p>
      <h1 className="max-w-md font-serif text-3xl font-semibold text-primary">
        We couldn’t find this trip in this browser.
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        Demo trips are saved locally to the browser where they were created. Open the same browser and device, or
        create another trip preview.
      </p>
      <Link
        href="/home?preview=trips"
        className={buttonVariants({ size: 'touch' })}
      >
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        Back to your journeys
      </Link>
    </main>
  )
}

function TripWorkspaceContent({ record }: { record: StoredDemoTrip }) {
  const { trip } = record
  const creatorName = record.createdBy.displayName
  const cover = trip.cover ?? {
    src: '/images/udaipur-lake.png',
    alt: `${trip.destination} travel cover`,
  }
  const invitedEmails = trip.inviteEmails
  const createdAt = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(record.createdAt))

  return (
    <div className="min-h-dvh bg-background pb-12">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-8">
          <Link href="/home?preview=trips" aria-label="Back to TripSplit home" className="shrink-0">
            <Logo />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-secondary/70 px-3 py-1 text-xs font-medium text-secondary-foreground">
            <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />
            Demo workspace
          </span>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-7 px-5 pt-6 md:px-8 md:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/home?preview=trips"
            className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to your journeys
          </Link>
          <span className="text-xs text-muted-foreground">Created {createdAt}</span>
        </div>

        <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
          <div className="relative h-64 sm:h-80">
            <Image
              src={cover.src}
              alt={cover.alt}
              fill
              priority
              sizes="(min-width: 1024px) 1100px, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-5 sm:p-8">
              <span className="w-fit rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                Planning your journey
              </span>
              <h1 className="max-w-3xl font-serif text-3xl font-semibold text-white sm:text-5xl">
                {trip.name}
              </h1>
              <p className="flex items-center gap-2 text-sm text-white/90 sm:text-base">
                <MapPin className="size-4" aria-hidden="true" />
                {trip.origin} <span aria-hidden="true">→</span> {trip.destination}
              </p>
            </div>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Travel dates</p>
                <p className="text-sm font-medium text-foreground">
                  {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                <Coins className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Base currency</p>
                <p className="text-sm font-medium text-foreground">{trip.baseCurrency}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                <Users className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Planned travellers</p>
                <p className="text-sm font-medium text-foreground">{1 + invitedEmails.length}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
            <div className="mb-6 flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <p className="eyebrow text-coral-ink">The journey</p>
                <h2 className="font-serif text-2xl font-semibold text-primary sm:text-3xl">Your route</h2>
                <p className="text-sm text-muted-foreground">
                  {trip.stops.length} stops · {Math.max(0, trip.stops.length - 1)} travel segments
                </p>
              </div>
              <span className="hidden rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-primary sm:inline-flex">
                Itinerary draft
              </span>
            </div>

            <ol className="flex flex-col">
              {trip.stops.map((stop, index) => {
                const mode = stop.modeToNext ? TRAVEL_MODES[stop.modeToNext] : undefined
                const ModeIcon = mode?.icon
                const arrival = formatDateTime(stop.arrivalAt)
                const departure = formatDateTime(stop.departureAt)

                return (
                  <li key={stop.id} className="relative flex gap-4">
                    <div className="flex w-8 shrink-0 flex-col items-center">
                      <span className="z-10 flex size-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                        {index + 1}
                      </span>
                      {index < trip.stops.length - 1 && (
                        <span className="my-1 w-px flex-1 bg-border" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 pb-6">
                      <h3 className="font-medium text-foreground">{stop.name}</h3>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {arrival && (
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="size-3" aria-hidden="true" /> Arrive {arrival}
                          </span>
                        )}
                        {departure && <span>Depart {departure}</span>}
                        {stop.stayDuration && <span>Stay {stop.stayDuration}</span>}
                      </div>
                      {stop.notes && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{stop.notes}</p>}

                      {mode && ModeIcon && (
                        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                          <ModeIcon className="size-3.5 text-coral-ink" aria-hidden="true" />
                          <span>Next leg: {mode.label}</span>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>

          <aside className="flex flex-col gap-5">
            <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft">
              <p className="eyebrow text-coral-ink">Your group</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Travellers</h2>

              <div className="mt-4 flex items-center gap-3">
                <MemberAvatar name={creatorName} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{creatorName}</p>
                  <p className="text-xs text-muted-foreground">Trip admin · Creator</p>
                </div>
              </div>

              {invitedEmails.length > 0 && (
                <div className="mt-4 border-t border-border pt-4">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Invite list · Not sent</p>
                  <ul className="space-y-2">
                    {invitedEmails.map((email) => (
                      <li key={email} className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex size-7 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-foreground">
                          {email.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 truncate">{email}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-[1.75rem] border border-dashed border-primary/25 bg-secondary/40 p-5">
              <div className="flex items-center gap-2 text-primary">
                <Info className="size-4" aria-hidden="true" />
                <p className="text-sm font-semibold">Demo workspace</p>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-secondary-foreground">
                This trip is saved only in this browser. It is not synced with other travellers or Firebase yet.
                Invitation delivery, shared expenses and live balances will be available when those services are connected.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                Your route and trip details are available here for this browser session and future visits on this device.
              </p>
            </section>

            <Link
              href="/trips/new"
              className={buttonVariants({ variant: 'outline', className: 'w-full' })}
            >
              <Compass data-icon="inline-start" aria-hidden="true" />
              Plan another journey
            </Link>
          </aside>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">A trip journal by TripSplit</p>
          <Link
            href="/home?preview=trips"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Return to your journeys
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </main>
    </div>
  )
}

export function TripWorkspacePreview({ tripId }: { tripId: string }) {
  const [record, setRecord] = useState<StoredDemoTrip | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setRecord(getStoredDemoTrip(tripId) ?? null)
    setLoaded(true)
  }, [tripId])

  if (!loaded) return <WorkspaceLoading />
  if (!record) return <WorkspaceMissing />

  return <TripWorkspaceContent record={record} />
}
