'use client'

import { Plus, Ticket } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { useJoinTripDialog } from '@/components/dashboard/join-trip-dialog'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function FirstTripEmptyState() {
  const { openJoinTrip } = useJoinTripDialog()

  return (
    <section
      id="journeys"
      aria-labelledby="empty-title"
      className="grid scroll-mt-24 overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft md:grid-cols-[1fr_1.1fr]"
    >
      <div className="relative aspect-[4/3] md:aspect-auto md:min-h-80">
        <Image
          src="/images/empty-journal.png"
          alt=""
          fill
          priority
          sizes="(min-width: 768px) 360px, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col justify-center gap-5 p-6 sm:p-9">
        <div className="flex flex-col gap-3">
          <p className="eyebrow text-coral-ink">Your travel journal</p>
          <h2 id="empty-title" className="font-serif text-3xl leading-tight font-semibold text-primary text-balance sm:text-4xl">
            Your next story starts here.
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground text-pretty">
            You haven&apos;t joined any trips yet. Let&apos;s change that.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row md:flex-col xl:flex-row">
          <Link href="/trips/new" className={cn(buttonVariants({ size: 'touch' }), 'h-12 px-6 text-base')}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Create your first trip
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openJoinTrip()}
            className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'h-12 px-6 text-base text-primary')}
          >
            <Ticket data-icon="inline-start" aria-hidden="true" />
            Join an existing trip
          </button>
        </div>
      </div>
    </section>
  )
}
