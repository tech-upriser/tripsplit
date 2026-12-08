'use client'

import { AlertCircle, ArrowRight, Compass, LogIn, Plus, RotateCw, Ticket } from 'lucide-react'
import Link from 'next/link'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { BalancesSummary } from '@/components/dashboard/balances-summary'
import { FeaturedJourney } from '@/components/dashboard/featured-journey'
import { FirstTripEmptyState } from '@/components/dashboard/first-trip-empty-state'
import { useJoinTripDialog } from '@/components/dashboard/join-trip-dialog'
import { UpcomingTripsSection } from '@/components/dashboard/upcoming-trips-section'
import { Welcome } from '@/components/dashboard/welcome'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useLiveDashboard } from '@/lib/dashboard/use-live-dashboard'
import type { DateKey } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

export function LiveHomeDashboard({ initialToday }: { initialToday: DateKey }) {
  const { openAuth } = useAuthDialog()
  const { openJoinTrip } = useJoinTripDialog()
  const {
    status,
    firstName,
    journeys,
    balances,
    ledgerIssues,
    error,
    balancesError,
    retry,
  } = useLiveDashboard(initialToday)

  if (status === 'auth-loading') {
    return (
      <div
        className="flex max-w-4xl flex-col gap-10"
        aria-busy="true"
        aria-label="Checking your account"
        data-testid="home-auth-loading"
      >
        <div className="flex flex-col gap-4">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-11 w-full max-w-md" />
          <Skeleton className="h-5 w-72" />
          <div className="flex gap-3 pt-1">
            <Skeleton className="h-12 w-40 rounded-full" />
            <Skeleton className="h-12 w-36 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-[30rem] w-full rounded-[2rem]" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </div>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return (
      <div className="flex max-w-4xl flex-col gap-10" data-testid="home-unauthenticated">
        <Welcome />
        <section
          aria-labelledby="home-signin-title"
          className="flex flex-col items-start gap-5 rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-9"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
            <LogIn className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-2">
            <p className="eyebrow text-coral-ink">Your travel journal</p>
            <h2 id="home-signin-title" className="font-serif text-3xl font-semibold text-primary">
              Sign in to see your trips and balances
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
              Your itineraries, group expenses, and unsettled balances sync privately to your TripSplit account.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="touch" onClick={() => openAuth('login')}>
              Log in
            </Button>
            <Button variant="outline" size="touch" onClick={() => openAuth('signup')}>
              Create free account
            </Button>
          </div>
        </section>
      </div>
    )
  }

  if (status === 'loading') {
    return (
      <div
        className="flex max-w-4xl flex-col gap-10"
        aria-busy="true"
        aria-label="Loading your trips and balances"
        data-testid="home-dashboard-loading"
      >
        <Welcome firstName={firstName} />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[30rem] w-full rounded-[2rem]" />
          <div className="flex items-center justify-between px-1 pt-1">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-4 w-72" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-32 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="flex max-w-4xl flex-col gap-10" data-testid="home-dashboard-error">
        <Welcome firstName={firstName} />
        <section
          role="alert"
          aria-labelledby="home-error-title"
          className="flex flex-col items-start gap-4 rounded-[2rem] border border-destructive/25 bg-card p-6 shadow-soft sm:p-9"
        >
          <span className="flex size-11 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 id="home-error-title" className="font-serif text-2xl font-semibold text-primary">
              We couldn&apos;t load your dashboard
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
              {error || 'Check your internet connection and try again. None of your trips or expenses have changed.'}
            </p>
          </div>
          <Button type="button" size="touch" variant="outline" onClick={retry}>
            <RotateCw data-icon="inline-start" aria-hidden="true" />
            Try again
          </Button>
        </section>
      </div>
    )
  }

  const totalTrips = journeys.allJourneys.length
  const hasTrips = totalTrips > 0
  const hasFeaturedOrUpcoming = journeys.featured.length > 0 || journeys.upcoming.length > 0

  return (
    <div className="flex max-w-4xl flex-col gap-10" data-testid="home-dashboard-live">
      <Welcome firstName={firstName} />

      {!hasTrips ? (
        <FirstTripEmptyState />
      ) : hasFeaturedOrUpcoming ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-6" data-testid="home-featured-journeys">
            {journeys.featured.map((trip, index) => (
              <FeaturedJourney key={trip.id} trip={trip} priority={index === 0} />
            ))}
          </div>

          <div className="flex items-center justify-between px-1 pt-1">
            <p className="text-sm text-muted-foreground">
              {totalTrips} {totalTrips === 1 ? 'trip' : 'trips'} in your journal
            </p>
            <Link
              href="/trips"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              View all journeys
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <section
          aria-labelledby="no-active-trips-title"
          data-testid="home-no-active-trips"
          className="flex flex-col gap-5 rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-9"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-2">
            <p className="eyebrow text-coral-ink">Between journeys</p>
            <h2 id="no-active-trips-title" className="font-serif text-3xl font-semibold text-primary">
              No active or upcoming trips right now.
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
              Start planning your next getaway or revisit your {totalTrips}{' '}
              {totalTrips === 1 ? 'past trip' : 'past trips'} in your journal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/trips/new" className={cn(buttonVariants({ size: 'touch' }), 'h-12 px-6 text-base')}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Create a trip
            </Link>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => openJoinTrip()}
              className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'h-12 px-6 text-base text-primary')}
            >
              <Ticket data-icon="inline-start" aria-hidden="true" />
              Join a trip
            </button>
            <Link
              href="/trips"
              className="inline-flex items-center gap-1.5 px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              View all journeys
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {journeys.upcoming.length > 0 && <UpcomingTripsSection trips={journeys.upcoming} />}

      {hasTrips && (
        <BalancesSummary
          balances={balances}
          ledgerIssues={ledgerIssues}
          errorMessage={balancesError}
          onRetry={retry}
        />
      )}
    </div>
  )
}
