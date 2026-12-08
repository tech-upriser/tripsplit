'use client'

import { Plus, Ticket } from 'lucide-react'
import Link from 'next/link'
import { useSyncExternalStore } from 'react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { useJoinTripDialog } from '@/components/dashboard/join-trip-dialog'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const noopSubscribe = () => () => {}

function greetingForHour(hour: number) {
  if (hour < 5) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/** Uses the visitor's own clock; the server renders a neutral greeting. */
function useGreeting() {
  return useSyncExternalStore(
    noopSubscribe,
    () => greetingForHour(new Date().getHours()),
    () => 'Hello',
  )
}

export function Welcome({ firstName }: { firstName?: string }) {
  const greeting = useGreeting()
  const { authUser, userProfile } = useAuthDialog()
  const { openJoinTrip } = useJoinTripDialog()
  const authName = (userProfile?.displayName || authUser?.displayName || '').trim()
  const emailName = authUser?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || ''
  const derivedEmailFirst = emailName
    ? emailName.split(/\s+/)[0]!.replace(/^./, (char) => char.toUpperCase())
    : ''
  const resolvedFirstName =
    authName.split(/\s+/)[0] || derivedEmailFirst || (firstName?.trim() ?? '')

  return (
    <section id="top" aria-labelledby="welcome-title" className="flex scroll-mt-24 flex-col gap-5">
      <div className="flex flex-col gap-3">
        <p className="eyebrow text-coral-ink">
          {resolvedFirstName ? `${greeting}, ${resolvedFirstName}.` : `${greeting}.`}
        </p>
        <h1
          id="welcome-title"
          className="font-serif text-4xl leading-[1.05] font-semibold tracking-tight text-primary text-balance sm:text-5xl"
        >
          Where are we going <span className="italic text-coral-ink">next?</span>
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground text-pretty md:text-lg">
          Your adventures, your people, all in one place.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-row">
        <Link
          href="/trips/new"
          className={cn(buttonVariants({ size: 'touch' }), 'h-12 px-3 text-sm sm:px-6 sm:text-base')}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          Create a trip
        </Link>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openJoinTrip()}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'touch' }),
            'h-12 px-3 text-sm text-primary sm:px-6 sm:text-base',
          )}
        >
          <Ticket data-icon="inline-start" aria-hidden="true" />
          Join a trip
        </button>
      </div>
    </section>
  )
}
