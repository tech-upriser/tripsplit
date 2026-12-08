'use client'

import { useState, type FormEvent } from 'react'
import { Link2, LoaderCircle, MessageCircle, Search, ShieldCheck, Ticket, UserPlus, X } from 'lucide-react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { findPublicProfileByTripSplitId } from '@/lib/data/invitation-service'
import type { PublicUserProfile } from '@/lib/types/invitation'
import type { DashboardUser } from '@/lib/types/dashboard'

export function StepInvites({
  creator,
  selectedInvitees,
  onAddInvitee,
  onRemoveInvitee,
}: {
  creator: DashboardUser
  selectedInvitees: PublicUserProfile[]
  onAddInvitee: (profile: PublicUserProfile) => void
  onRemoveInvitee: (uid: string) => void
}) {
  const { authUser, userProfile } = useAuthDialog()
  const [queryId, setQueryId] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [foundProfile, setFoundProfile] = useState<PublicUserProfile | null>(null)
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
          Search and add your friends here. We’ll send each invitation automatically after your trip is created.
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

      <div className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-6" data-testid="create-trip-invite-search">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <UserPlus className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow text-coral-ink">Invite registered friends now</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Add by @TripSplitID</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Enter a friend’s unique TripSplit ID. They’ll receive an invitation when you create this trip.
            </p>
          </div>
        </div>

        {authUser ? (
          <form
            onSubmit={async (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault()
              if (searching) return
              if (!queryId.trim()) {
                setSearchError('Enter your friend’s @TripSplitID first.')
                return
              }
              setSearching(true)
              setSearchError('')
              setFoundProfile(null)
              try {
                const result = await findPublicProfileByTripSplitId(queryId)
                if (!result.ok) {
                  setSearchError(result.message)
                } else {
                  setFoundProfile(result.profile)
                }
              } catch {
                setSearchError('Could not search right now. Please try again.')
              } finally {
                setSearching(false)
              }
            }}
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
          >
            <Input
              type="text"
              value={queryId}
              onChange={(event) => {
                setQueryId(event.target.value)
                setSearchError('')
                setFoundProfile(null)
              }}
              placeholder="@yourfriend"
              aria-label="Friend’s TripSplit ID"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={searching}
              data-testid="create-trip-trip-split-id-input"
              className="h-11 rounded-xl border-border bg-background font-mono text-sm"
            />
            <Button type="submit" size="lg" disabled={searching} className="shrink-0">
              {searching ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search data-icon="inline-start" aria-hidden="true" />}
              {searching ? 'Searching…' : 'Search ID'}
            </Button>
          </form>
        ) : (
          <p className="mt-4 rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            Sign in to find friends by TripSplit ID. You can still share a join link after creating the trip.
          </p>
        )}

        {searchError && <p role="alert" className="mt-3 text-sm text-destructive">{searchError}</p>}

        {foundProfile && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-primary/15 bg-secondary/40 p-4 sm:flex-row sm:items-center">
            <MemberAvatar name={foundProfile.displayName} className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{foundProfile.displayName}</p>
              <p className="truncate font-mono text-xs text-primary">{foundProfile.tripSplitId}</p>
            </div>
            {foundProfile.uid === authUser?.uid ? (
              <span className="text-xs font-medium text-muted-foreground">That’s your account</span>
            ) : selectedInvitees.some((profile) => profile.uid === foundProfile.uid) ? (
              <span className="text-xs font-semibold text-primary">Already added</span>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onAddInvitee(foundProfile)
                  setFoundProfile(null)
                  setQueryId('')
                  setSearchError('')
                }}
              >
                <UserPlus data-icon="inline-start" aria-hidden="true" />
                Add to trip
              </Button>
            )}
          </div>
        )}

        {selectedInvitees.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">People to invite</p>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
                {selectedInvitees.length} selected
              </span>
            </div>
            <ul className="mt-3 flex flex-col gap-2">
              {selectedInvitees.map((profile) => (
                <li key={profile.uid} className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5">
                  <MemberAvatar name={profile.displayName} className="size-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{profile.displayName}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{profile.tripSplitId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveInvitee(profile.uid)}
                    aria-label={`Remove ${profile.tripSplitId} from invite list`}
                    className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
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
