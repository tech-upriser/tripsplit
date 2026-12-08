'use client'

import { Link2, MessageCircle, Search, ShieldCheck, Ticket } from 'lucide-react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import type { DashboardUser } from '@/lib/types/dashboard'

export function StepInvites({ creator }: { creator: DashboardUser }) {
  const { userProfile } = useAuthDialog()
  const creatorName = userProfile?.displayName || creator.displayName
  const creatorSub = userProfile?.tripSplitId || 'Trip organiser'

  return (
    <section aria-labelledby="step-invites-title" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-coral-ink">Chapter 3 · Invite your people</p>
        <h1 id="step-invites-title" className="font-serif text-3xl leading-tight font-semibold text-primary sm:text-4xl">
          Who&apos;s coming along?
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Create the trip first. Once it is live, invite registered travellers by @TripSplitID or share a WhatsApp join link.
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-muted-foreground">Trip organiser</p>
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Creator
          </span>
        </div>
        <div className="flex items-center gap-3.5">
          <MemberAvatar name={creatorName} className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{creatorName}</p>
            <p className="truncate text-sm text-muted-foreground">{creatorSub}</p>
          </div>
        </div>
      </div>

      <div className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-6">
        <p className="eyebrow text-coral-ink">Invite after creation</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Bring your group together</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
              <Search className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-3 font-semibold text-foreground">Find by @TripSplitID</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Search for friends who already have TripSplit accounts. No email addresses are needed.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-background p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
              <MessageCircle className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-3 font-semibold text-foreground">Share on WhatsApp</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Share the unique six-character code or join link with anyone you want to invite.
            </p>
          </div>
        </div>
        <p className="mt-5 rounded-xl bg-secondary/45 px-4 py-3 text-sm leading-relaxed text-secondary-foreground">
          Every joined traveller can edit the shared trip details and itinerary while the trip is active.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 font-mono tracking-widest">
            <Ticket className="size-3.5" aria-hidden="true" />
            Unique code generated automatically
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5">
            <Link2 className="size-3.5" aria-hidden="true" />
            Join link ready in your workspace
          </span>
        </div>
      </div>
    </section>
  )
}
