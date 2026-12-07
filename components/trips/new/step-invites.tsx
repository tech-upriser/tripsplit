'use client'

import { Link2, MailPlus, ShieldCheck, Ticket, UserPlus, X } from 'lucide-react'
import { useId, useState } from 'react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { TripInviteDraft } from '@/lib/types/trip'
import { cn } from '@/lib/utils'
import { validateInviteeEmail } from '@/lib/validation/trip'

interface StepInvitesProps {
  creator: DashboardUser
  invites: TripInviteDraft[]
  skipInvites: boolean
  onAddInvite: (email: string) => void
  onRemoveInvite: (id: string) => void
  onToggleSkip: (skip: boolean) => void
}

export function StepInvites({
  creator,
  invites,
  skipInvites,
  onAddInvite,
  onRemoveInvite,
  onToggleSkip,
}: StepInvitesProps) {
  const id = useId()
  const { userProfile } = useAuthDialog()
  const [emailInput, setEmailInput] = useState('')
  const [error, setError] = useState<string>()
  const creatorName = userProfile?.displayName || creator.displayName
  const creatorSub = userProfile?.tripSplitId || 'Trip Admin'

  function handleAdd() {
    const validationError = validateInviteeEmail(
      emailInput,
      invites.map((inv) => inv.email),
    )
    setError(validationError)
    if (validationError) return
    onAddInvite(emailInput.trim().toLowerCase())
    setEmailInput('')
    if (skipInvites) onToggleSkip(false)
  }

  return (
    <section aria-labelledby="step-invites-title" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-coral-ink">Chapter 3 · Invite your people</p>
        <h1 id="step-invites-title" className="font-serif text-3xl leading-tight font-semibold text-primary sm:text-4xl">
          Who&apos;s coming along?
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Note planned companions now, or skip and invite travellers by @TripSplitID, 6-character code, or WhatsApp once your trip is live.
        </p>
      </div>

      {/* Trip Admin Preview */}
      <div className="flex flex-col gap-4 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-muted-foreground">Trip organiser</p>
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Admin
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

      {/* Add friends by email */}
      <div className="flex flex-col gap-5 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-6">
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor={`${id}-invite-email`}>Invite friends by email</FieldLabel>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              id={`${id}-invite-email`}
              type="email"
              inputMode="email"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value)
                if (error) setError(undefined)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAdd()
                }
              }}
              placeholder="friend@example.com"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-invite-error` : `${id}-invite-hint`}
              className="h-12 flex-1 rounded-xl bg-background px-4 text-base md:text-[0.9375rem]"
            />
            <Button type="button" size="touch" onClick={handleAdd} className="h-12 px-5">
              <UserPlus data-icon="inline-start" aria-hidden="true" />
              Add person
            </Button>
          </div>
          {error ? (
            <FieldError id={`${id}-invite-error`}>{error}</FieldError>
          ) : (
            <FieldDescription id={`${id}-invite-hint`}>
              Adding an email records it as a planned invitee. You can share the trip's join code after creating it.
            </FieldDescription>
          )}
        </Field>

        {invites.length > 0 && (
          <ul className="flex flex-col gap-2 border-t border-border pt-4" aria-label="Planned invitees">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5"
              >
                <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-foreground">
                  <MailPlus className="size-4 shrink-0 text-coral-ink" aria-hidden="true" />
                  <span className="truncate">{invite.email}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onRemoveInvite(invite.id)}
                  aria-label={`Remove ${invite.email}`}
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-border pt-4">
          <button
            type="button"
            aria-pressed={skipInvites}
            onClick={() => onToggleSkip(!skipInvites)}
            className={cn(
              'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
              skipInvites
                ? 'border-primary bg-secondary/70 font-semibold text-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            <span>Skip invitations for now — I&apos;ll invite people later</span>
            <span
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-full border text-xs',
                skipInvites ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
              )}
            >
              {skipInvites ? '✓' : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Shareable link & 6-char code readiness card */}
      <div className="flex flex-col gap-3 rounded-[1.75rem] border border-dashed border-primary/25 bg-secondary/40 p-5 text-sm text-secondary-foreground sm:p-6">
        <p className="flex items-center gap-2 font-semibold text-primary">
          <Ticket className="size-4 text-coral-ink" aria-hidden="true" />
          Shareable invite link &amp; 6-character code
        </p>
        <p className="leading-relaxed">
          After you create the trip, TripSplit generates a unique six-character code and shareable link. Friends can sign in and join with either one.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 font-mono tracking-widest">
            <Link2 className="size-3.5" aria-hidden="true" />
            Code appears after creation
          </span>
        </div>
      </div>
    </section>
  )
}
