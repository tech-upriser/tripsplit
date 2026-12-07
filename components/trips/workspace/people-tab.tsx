'use client'

import { Info, Mail, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { TripWorkspaceMember } from '@/lib/types/trip'

function displayNameFromEmail(email: string) {
  const local = email.split('@')[0] ?? email
  return local.replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function PeopleTab({
  members,
  lockedMemberIds = [],
  onSaveMembers,
}: {
  members: TripWorkspaceMember[]
  lockedMemberIds?: string[]
  onSaveMembers: (members: TripWorkspaceMember[]) => void
}) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')

  function addInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Enter a valid email address.')
      return
    }
    if (members.some((member) => member.email.toLowerCase() === normalized)) {
      setError('This email is already in the trip group.')
      return
    }

    const member: TripWorkspaceMember = {
      id: `invite-${Date.now().toString(36)}-${normalized}`,
      name: displayNameFromEmail(normalized),
      email: normalized,
      role: 'member',
      status: 'pending-invite',
    }
    onSaveMembers([...members, member])
    setEmail('')
    setError('')
  }

  function removeInvite(memberId: string) {
    onSaveMembers(members.filter((member) => member.id !== memberId))
  }

  const joinedCount = members.filter((member) => member.status === 'joined').length
  const pendingCount = members.filter((member) => member.status === 'pending-invite').length
  const formerCount = members.filter((member) => member.status === 'left').length

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
      <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow text-coral-ink">The group</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Travellers</h2>
            <p className="mt-1 text-sm text-muted-foreground">The people you are planning this journey with.</p>
          </div>
          <div className="flex gap-2 text-xs">
            <span className="rounded-full bg-secondary px-3 py-1.5 font-medium text-primary">{joinedCount} joined</span>
            <span className="rounded-full border border-border px-3 py-1.5 font-medium text-muted-foreground">{pendingCount} pending</span>
            {formerCount > 0 && <span className="rounded-full border border-border px-3 py-1.5 font-medium text-muted-foreground">{formerCount} former</span>}
          </div>
        </div>

        <ul className="mt-6 divide-y divide-border">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
              <MemberAvatar name={member.name} className="size-11" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">{member.name}</p>
                  {member.role === 'admin' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                      <ShieldCheck className="size-3" aria-hidden="true" /> Admin
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {member.status === 'joined' ? 'Joined the trip' : member.status === 'left' ? 'Former traveller' : 'Invitation pending · not sent'}
                </p>
              </div>
              {member.status === 'pending-invite' && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={lockedMemberIds.includes(member.id)}
                  title={lockedMemberIds.includes(member.id) ? 'This person is included in a saved expense split.' : 'Remove invite'}
                  onClick={() => removeInvite(member.id)}
                  aria-label={`Remove ${member.email} from invite list`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={addInvite} className="mt-7 rounded-2xl border border-dashed border-primary/25 bg-secondary/30 p-4">
          <div className="flex items-center gap-2 text-primary">
            <UserPlus className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">Add someone to the plan</p>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              className="h-11 rounded-xl border-border bg-background"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="friend@example.com"
              aria-label="Traveller email"
            />
            <Button type="submit" className="shrink-0">
              <Mail data-icon="inline-start" aria-hidden="true" /> Add invite
            </Button>
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
        </form>
      </section>

      <aside className="flex flex-col gap-4">
        <div className="rounded-[1.5rem] border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-primary">
            <Info className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">About invitations</p>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            This is demo mode. Adding an email saves it to this browser's invite list, but no email is delivered and no account is added to the trip.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Real invitations and member access will be enabled after authentication and Firebase are connected.
          </p>
        </div>

        <div className="rounded-[1.5rem] bg-secondary/55 p-5">
          <p className="font-serif text-xl font-semibold text-primary">A trip is better together.</p>
          <p className="mt-2 text-sm leading-relaxed text-secondary-foreground">
            Keep the people in the loop while the plan comes together. Pending invitees are shown separately from joined travellers.
          </p>
        </div>
      </aside>
    </div>
  )
}
