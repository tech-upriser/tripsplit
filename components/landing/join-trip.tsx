'use client'

import { ArrowRight, Ticket } from 'lucide-react'
import { useId, useState } from 'react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export function JoinTrip() {
  const id = useId()
  const { openAuth } = useAuthDialog()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validateInviteCode(value)
    setError(message)
    if (message) return
    const code = normalizeInviteCode(value)
    setValue(code)
    // The code is only checked for format here; trip lookup happens after sign-in.
    openAuth('signup', { inviteCode: code })
  }

  return (
    <section id="join" aria-labelledby="join-title" className="scroll-mt-20 py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="grid gap-10 rounded-[2rem] border border-border bg-secondary/60 p-6 sm:p-10 md:grid-cols-[1fr_1.1fr] md:items-center md:p-14">
          <div className="flex flex-col gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Ticket className="size-5" aria-hidden="true" />
            </span>
            <h2 id="join-title" className="font-serif text-3xl font-semibold text-primary text-balance md:text-5xl">
              Got an invite?
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground md:text-lg">
              Your friends are already planning something. Jump right in.
            </p>
          </div>

          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor={`${id}-code`}>Trip invite code</FieldLabel>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  id={`${id}-code`}
                  name="inviteCode"
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value)
                    if (error) setError(undefined)
                  }}
                  placeholder="e.g. RJ24XQ"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={120}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${id}-${error ? 'error' : 'hint'}`}
                  className="h-13 flex-1 rounded-xl bg-card px-4 font-mono text-lg tracking-[0.25em] uppercase placeholder:tracking-normal placeholder:normal-case md:text-lg"
                />
                <Button type="submit" size="touch" className="h-13 px-6 text-base">
                  Find My Trip
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
              {error ? (
                <FieldError id={`${id}-error`}>{error}</FieldError>
              ) : (
                <FieldDescription id={`${id}-hint`}>
                  Six letters or numbers. You can also paste the full invite link.
                </FieldDescription>
              )}
            </Field>
            <p className="text-sm leading-relaxed text-muted-foreground">
              You&apos;ll sign in or create a free account first, then we&apos;ll take you to the trip.
            </p>
          </form>
        </div>
      </div>
    </section>
  )
}
