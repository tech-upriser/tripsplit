'use client'

import { Bell, Check, LoaderCircle, MapPin, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { navHref } from '@/components/app-shell/nav-items'
import { useSectionNav } from '@/components/app-shell/section-nav-provider'
import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ActivityItemView } from '@/lib/dashboard/activity'
import type { DemoScenario } from '@/lib/data/dashboard-repository'
import {
  acceptTripInvitation,
  declineTripInvitation,
  subscribeToIncomingInvitations,
} from '@/lib/data/invitation-service'
import type { TripInvitation } from '@/lib/types/invitation'

function formatInviteDate(iso: string) {
  if (!iso) return 'Just now'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Recently'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(date)
}

export function NotificationsMenu({
  items,
  scenario,
}: {
  items: ActivityItemView[]
  scenario?: DemoScenario
}) {
  const router = useRouter()
  const { authUser } = useAuthDialog()
  const { setActive } = useSectionNav()
  const [open, setOpen] = useState(false)
  const [invitations, setInvitations] = useState<TripInvitation[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!authUser) {
      setInvitations([])
      return
    }
    return subscribeToIncomingInvitations(authUser.uid, (next) => {
      setInvitations(next)
    })
  }, [authUser])

  const pendingCount = invitations.length
  const showDemoActivity = !authUser && items.length > 0
  const badgeCount = authUser ? pendingCount : 0

  async function handleAccept(invitation: TripInvitation) {
    if (busyId) return
    setBusyId(invitation.id)
    try {
      const result = await acceptTripInvitation(invitation.id)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success(`Joined ${invitation.tripName}.`)
      setOpen(false)
      router.push(`/trips/${encodeURIComponent(result.tripId)}`)
      router.refresh()
    } finally {
      setBusyId(null)
    }
  }

  async function handleDecline(invitation: TripInvitation) {
    if (busyId) return
    setBusyId(invitation.id)
    try {
      const result = await declineTripInvitation(invitation.id)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success('Invitation declined.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-testid="notifications-bell-button"
        className="relative flex size-11 items-center justify-center rounded-full text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
        aria-label={badgeCount > 0 ? `Trip invitations, ${badgeCount} pending` : 'Notifications'}
      >
        <Bell className="size-5" aria-hidden="true" />
        {badgeCount > 0 && (
          <span
            data-testid="notifications-badge-count"
            className="absolute top-1.5 right-1.5 flex min-w-4.5 items-center justify-center rounded-full bg-coral px-1 text-[10px] leading-4 font-bold text-white ring-2 ring-background"
          >
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] gap-0 rounded-2xl p-0 shadow-lift">
        <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3.5">
          <p className="font-serif text-lg font-semibold text-primary">Trip invitations</p>
          <p className="text-xs font-medium text-muted-foreground">
            {pendingCount > 0 ? `${pendingCount} pending` : 'All caught up'}
          </p>
        </div>

        {authUser ? (
          pendingCount === 0 ? (
            <p className="px-4 py-6 text-sm leading-relaxed text-muted-foreground">
              No pending trip invitations right now. When a friend invites you using your TripSplit ID, it will appear here.
            </p>
          ) : (
            <ul className="flex max-h-96 flex-col divide-y divide-border overflow-y-auto p-2" data-testid="incoming-invitations-list">
              {invitations.map((invitation) => {
                const isBusy = busyId === invitation.id
                return (
                  <li key={invitation.id} data-testid={`invitation-item-${invitation.id}`} className="flex flex-col gap-3 rounded-xl p-3">
                    <div className="flex items-start gap-3">
                      <MemberAvatar name={invitation.senderName} className="size-9 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-base font-semibold text-primary">{invitation.tripName}</p>
                        {(invitation.tripOrigin || invitation.tripDestination) && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="size-3 shrink-0" aria-hidden="true" />
                            <span>
                              {[invitation.tripOrigin, invitation.tripDestination].filter(Boolean).join(' → ')}
                            </span>
                          </p>
                        )}
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          Invited by <span className="font-semibold text-foreground">{invitation.senderName}</span>
                          {invitation.senderTripSplitId && (
                            <>
                              {' '}
                              <span className="font-mono text-[11px] text-primary">{invitation.senderTripSplitId}</span>
                            </>
                          )}
                          {' · '}
                          <time dateTime={invitation.createdAt}>{formatInviteDate(invitation.createdAt)}</time>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-12">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId !== null}
                        data-testid={`invitation-accept-${invitation.id}`}
                        onClick={() => void handleAccept(invitation)}
                        className="flex-1"
                      >
                        {isBusy ? (
                          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check data-icon="inline-start" aria-hidden="true" />
                        )}
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId !== null}
                        data-testid={`invitation-decline-${invitation.id}`}
                        onClick={() => void handleDecline(invitation)}
                        className="flex-1"
                      >
                        <X data-icon="inline-start" aria-hidden="true" />
                        Decline
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )
        ) : showDemoActivity ? (
          <ul className="flex max-h-80 flex-col overflow-y-auto p-2">
            {items.map((item) => (
              <li key={item.id} className="flex gap-3 rounded-xl p-2.5">
                <MemberAvatar name={item.actorName} className="size-8" />
                <div className="flex min-w-0 flex-col gap-0.5 text-sm leading-relaxed">
                  <p className="text-foreground">
                    <span className="font-semibold">{item.actorName}</span> {item.description}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.tripName} · <time dateTime={item.occurredAt}>{item.timeLabel}</time>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-sm leading-relaxed text-muted-foreground">
            Sign in to view your incoming trip invitations.
          </p>
        )}

        <div className="border-t border-border p-2">
          <Link
            href={navHref('activity', scenario)}
            onClick={() => {
              setActive('activity')
              setOpen(false)
            }}
            className="flex h-10 items-center justify-center rounded-xl text-sm font-semibold text-primary hover:bg-muted"
          >
            See all activity
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
