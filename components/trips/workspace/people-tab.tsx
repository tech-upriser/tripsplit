'use client'

import {
  Check,
  Clock,
  Copy,
  Info,
  LoaderCircle,
  LogOut,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  cancelTripInvitation,
  findPublicProfileByTripSplitId,
  sendTripInvitation,
} from '@/lib/data/invitation-service'
import { buildTripInviteLink, buildWhatsAppShareUrl } from '@/lib/trips/whatsapp'
import type { PublicUserProfile, TripInvitation } from '@/lib/types/invitation'
import type { TripWorkspaceMember } from '@/lib/types/trip'
import { cn } from '@/lib/utils'

function timestampLabel(value?: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function PeopleTab({
  members,
  tripId,
  tripName = 'group',
  inviteCode,
  currentUserId,
  isAdmin = false,
  isActiveMember = true,
  isFormerMember = false,
  tripStatus = 'active',
  pendingInvitations = [],
  onRequestLeaveTrip,
}: {
  members: TripWorkspaceMember[]
  lockedMemberIds?: string[]
  onSaveMembers?: (members: TripWorkspaceMember[]) => void
  tripId?: string
  tripName?: string
  inviteCode?: string
  currentUserId?: string
  isAdmin?: boolean
  isActiveMember?: boolean
  isFormerMember?: boolean
  tripStatus?: 'active' | 'closed'
  pendingInvitations?: TripInvitation[]
  onRequestLeaveTrip?: () => void
}) {
  const [queryId, setQueryId] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [foundProfile, setFoundProfile] = useState<PublicUserProfile | null>(null)
  const [inviting, setInviting] = useState(false)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  const activeMembers = members.filter((member) => member.status === 'joined')
  const formerMembers = members.filter((member) => member.status === 'left')
  const canInviteById = Boolean(tripId && isAdmin && isActiveMember && tripStatus === 'active')
  const canShareLink = Boolean(inviteCode && isActiveMember && tripStatus === 'active')

  const inviteLink =
    inviteCode && typeof window !== 'undefined'
      ? buildTripInviteLink(window.location.origin, inviteCode)
      : inviteCode
        ? `/home?join=${encodeURIComponent(inviteCode)}`
        : ''
  const whatsAppUrl = inviteLink ? buildWhatsAppShareUrl(tripName, inviteLink) : ''

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canInviteById || searching) return

    setSearching(true)
    setSearchError('')
    setNotFound(false)
    setFoundProfile(null)

    try {
      const result = await findPublicProfileByTripSplitId(queryId)
      if (!result.ok) {
        if (result.code === 'not-found') {
          setNotFound(true)
        } else {
          setSearchError(result.message)
        }
        return
      }
      setFoundProfile(result.profile)
    } finally {
      setSearching(false)
    }
  }

  async function handleSendInvite() {
    if (!tripId || !foundProfile || inviting) return
    setInviting(true)
    try {
      const result = await sendTripInvitation(tripId, foundProfile)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success(`Invitation sent to ${foundProfile.displayName} (${foundProfile.tripSplitId}).`)
      setFoundProfile(null)
      setQueryId('')
    } finally {
      setInviting(false)
    }
  }

  async function handleCancelInvite(invitation: TripInvitation) {
    if (cancellingId) return
    setCancellingId(invitation.id)
    try {
      const result = await cancelTripInvitation(invitation.id)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success(`Cancelled invitation for ${invitation.recipientName}.`)
    } finally {
      setCancellingId(null)
    }
  }

  async function copyCode() {
    if (!inviteCode) return
    try {
      await navigator.clipboard.writeText(inviteCode)
      setCopied('code')
      toast.success('Invite code copied.')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      toast.error('Could not copy the code.')
    }
  }

  async function copyLink() {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied('link')
      toast.success('Invitation link copied.')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      toast.error('Could not copy the invitation link.')
    }
  }

  const foundIsSelf = Boolean(foundProfile && currentUserId && foundProfile.uid === currentUserId)
  const foundExistingMember = foundProfile
    ? members.find((member) => member.id === foundProfile.uid)
    : undefined
  const foundPendingInvite = foundProfile
    ? pendingInvitations.find((inv) => inv.recipientUid === foundProfile.uid && inv.status === 'pending')
    : undefined

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start">
      <div className="flex flex-col gap-6">
        {canInviteById && (
          <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7" data-testid="add-travellers-section">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                <UserPlus className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-coral-ink">Add travellers</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Find friends on TripSplit</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Find your friends using their TripSplit ID. No email addresses needed.
                </p>
              </div>
            </div>

            <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="text"
                  value={queryId}
                  onChange={(event) => {
                    setQueryId(event.target.value)
                    setSearchError('')
                    setNotFound(false)
                  }}
                  placeholder="Search by @TripSplitID"
                  aria-label="Search by @TripSplitID"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={searching}
                  data-testid="search-tripsplit-id-input"
                  className="h-11 rounded-xl border-border bg-background pr-4 pl-10 font-mono text-sm"
                />
              </div>
              <Button type="submit" size="lg" disabled={searching} data-testid="search-tripsplit-id-button" className="shrink-0">
                {searching ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Search data-icon="inline-start" aria-hidden="true" />}
                {searching ? 'Searching…' : 'Search'}
              </Button>
            </form>

            {searchError && (
              <p role="alert" className="mt-3 text-xs text-destructive">
                {searchError}
              </p>
            )}

            {foundProfile && (
              <div
                data-testid="search-result-card"
                className="mt-4 flex flex-col gap-3 rounded-2xl border border-primary/15 bg-secondary/45 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <MemberAvatar name={foundProfile.displayName} className="size-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{foundProfile.displayName}</p>
                    <p className="truncate font-mono text-xs font-medium text-primary">{foundProfile.tripSplitId}</p>
                  </div>
                </div>
                {foundIsSelf ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                    <UserCheck className="size-3.5" aria-hidden="true" /> That’s you
                  </span>
                ) : foundExistingMember ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                    <UserCheck className="size-3.5" aria-hidden="true" />
                    {foundExistingMember.status === 'left' ? 'Former member' : 'Already in trip'}
                  </span>
                ) : foundPendingInvite ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-primary">
                    <Clock className="size-3.5" aria-hidden="true" /> Invitation sent
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="lg"
                    disabled={inviting}
                    data-testid="invite-user-button"
                    onClick={() => void handleSendInvite()}
                  >
                    {inviting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Send data-icon="inline-start" aria-hidden="true" />}
                    {inviting ? 'Sending…' : 'Invite to trip'}
                  </Button>
                )}
              </div>
            )}

            {notFound && (
              <div
                data-testid="search-not-found-card"
                className="mt-4 flex flex-col gap-3 rounded-2xl border border-dashed border-primary/25 bg-secondary/35 p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-primary">We couldn&apos;t find this person on TripSplit yet.</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    We couldn&apos;t find this TripSplit ID. Share your trip invitation link on WhatsApp so they can sign up and join automatically.
                  </p>
                </div>
                {canShareLink && (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="whatsapp-invite-not-found-link"
                      className={cn(buttonVariants({ size: 'sm' }), 'bg-[#183D32] text-white hover:bg-[#234638]')}
                    >
                      <MessageCircle data-icon="inline-start" aria-hidden="true" />
                      Share trip invitation on WhatsApp
                    </a>
                    <Button type="button" size="sm" variant="outline" onClick={copyLink}>
                      {copied === 'link' ? <Check data-icon="inline-start" aria-hidden="true" /> : <Copy data-icon="inline-start" aria-hidden="true" />}
                      {copied === 'link' ? 'Link copied' : 'Copy invitation link'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {pendingInvitations.length > 0 && (
          <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7" data-testid="pending-invitations-section">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow text-coral-ink">Waiting for response</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Pending invitations</h2>
              </div>
              <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                {pendingInvitations.length} pending
              </span>
            </div>
            <ul className="mt-5 divide-y divide-border">
              {pendingInvitations.map((invitation) => {
                const isCancelling = cancellingId === invitation.id
                return (
                  <li key={invitation.id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                    <MemberAvatar name={invitation.recipientName} className="size-10 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">{invitation.recipientName}</p>
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary">
                          <Clock className="size-3" aria-hidden="true" /> Invitation sent
                        </span>
                      </div>
                      {invitation.recipientTripSplitId && (
                        <p className="truncate font-mono text-xs text-muted-foreground">{invitation.recipientTripSplitId}</p>
                      )}
                    </div>
                    {isAdmin && (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={isCancelling}
                        data-testid={`cancel-invitation-${invitation.id}`}
                        onClick={() => void handleCancelInvite(invitation)}
                        aria-label={`Cancel invitation for ${invitation.recipientName}`}
                      >
                        {isCancelling ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
                        Cancel
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7" data-testid="travellers-list-section">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-coral-ink">The group</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Travellers</h2>
              <p className="mt-1 text-sm text-muted-foreground">People travelling together in this trip.</p>
            </div>
            <div className="flex gap-2 text-xs">
              <span className="rounded-full bg-secondary px-3 py-1.5 font-semibold text-primary">
                {activeMembers.length} active
              </span>
              {formerMembers.length > 0 && (
                <span className="rounded-full border border-border px-3 py-1.5 font-medium text-muted-foreground">
                  {formerMembers.length} former
                </span>
              )}
            </div>
          </div>

          <ul className="mt-6 divide-y divide-border">
            {members
              .filter((member) => member.status !== 'pending-invite')
              .map((member) => {
                const joined = timestampLabel(member.joinedAt)
                const left = timestampLabel(member.leftAt)
                return (
                  <li key={member.id} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
                    <MemberAvatar name={member.name} className="size-11 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {member.name}
                          {currentUserId && member.id === currentUserId ? ' (You)' : ''}
                        </p>
                        {member.role === 'admin' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                            <ShieldCheck className="size-3" aria-hidden="true" /> Admin
                          </span>
                        )}
                        {member.status === 'left' && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Former member
                          </span>
                        )}
                      </div>
                      {member.tripSplitId && (
                        <p className="truncate font-mono text-xs text-primary/80">{member.tripSplitId}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {joined ? `Joined ${joined}` : 'Joined the trip'}
                        {left ? ` · Left ${left}` : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
          </ul>
        </section>
      </div>

      <aside className="flex flex-col gap-4">
        {canShareLink && (
          <div className="rounded-[1.5rem] border border-primary/15 bg-secondary/45 p-5 shadow-soft" data-testid="whatsapp-share-card">
            <div className="flex items-center gap-2 text-primary">
              <Users className="size-4" aria-hidden="true" />
              <p className="text-sm font-semibold">Invite via WhatsApp or link</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-secondary-foreground">
              Friends not on TripSplit yet? Share the private invite link — they’ll join automatically after signing up.
            </p>
            <div className="mt-4 flex min-h-12 items-center justify-center rounded-xl border border-primary/15 bg-card px-4">
              <span className="font-mono text-xl font-bold tracking-[0.3em] text-primary">{inviteCode}</span>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="whatsapp-share-button"
                className={cn(buttonVariants({ size: 'lg' }), 'w-full')}
              >
                <MessageCircle data-icon="inline-start" aria-hidden="true" />
                Share on WhatsApp
              </a>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" size="sm" variant="outline" onClick={copyLink}>
                  {copied === 'link' ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                  {copied === 'link' ? 'Copied' : 'Copy link'}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={copyCode}>
                  {copied === 'code' ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                  {copied === 'code' ? 'Copied' : 'Copy code'}
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-[1.5rem] border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-primary">
            <Info className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">Privacy-first group</p>
          </div>
          {isAdmin ? (
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              You are the Trip Admin. Invite registered friends by their @TripSplitID or share a WhatsApp link for new travellers — private email addresses are never shown to the group.
            </p>
          ) : isActiveMember && tripStatus === 'active' && onRequestLeaveTrip ? (
            <>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                If your plans change, you can leave this trip. Your past expenses and balances stay intact and you keep read-only access to history.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                data-testid="leave-trip-button"
                onClick={onRequestLeaveTrip}
              >
                <LogOut data-icon="inline-start" aria-hidden="true" /> Leave trip
              </Button>
            </>
          ) : (
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              {isFormerMember
                ? 'You have left this trip and have read-only access to its historical ledger.'
                : 'Travellers are identified by their display name and TripSplit ID — private emails stay hidden.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  )
}
