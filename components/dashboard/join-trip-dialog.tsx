'use client'

import { ArrowRight, Info, LoaderCircle, Ticket } from 'lucide-react'
import { createContext, useCallback, useContext, useId, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { tripService } from '@/lib/data/trip-service'
import { cn } from '@/lib/utils'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

interface JoinTripDialogContextValue {
  openJoinTrip: (prefill?: string) => void
}

const JoinTripDialogContext = createContext<JoinTripDialogContextValue | null>(null)

export function JoinTripDialogProvider({
  children,
  initialCode,
}: {
  children: React.ReactNode
  /** Invite carried over from a pre-sign-in invitation link. */
  initialCode?: string
}) {
  const [open, setOpen] = useState(Boolean(initialCode))
  const [prefill, setPrefill] = useState(initialCode ?? '')
  const [session, setSession] = useState(0)

  const openJoinTrip = useCallback((code?: string) => {
    setPrefill(code ?? '')
    setSession((value) => value + 1)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openJoinTrip }), [openJoinTrip])

  return (
    <JoinTripDialogContext.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            'top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-full translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-t-3xl rounded-b-none p-0',
            'sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl',
          )}
        >
          <JoinTripForm key={session} prefill={prefill} />
        </DialogContent>
      </Dialog>
    </JoinTripDialogContext.Provider>
  )
}

export function useJoinTripDialog() {
  const context = useContext(JoinTripDialogContext)
  if (!context) throw new Error('useJoinTripDialog must be used within JoinTripDialogProvider')
  return context
}

function JoinTripForm({ prefill }: { prefill: string }) {
  const id = useId()
  const [value, setValue] = useState(prefill)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validateInviteCode(value)
    setError(message)
    setNotice(undefined)
    if (message) return

    const code = normalizeInviteCode(value)
    setValue(code)
    setPending(true)
    const result = await tripService.joinByInviteCode(code)
    setPending(false)
    if (result.ok) return
    if (result.code === 'not-configured') setNotice(result.message)
    else setError(result.message)
  }

  return (
    <div className="flex flex-col gap-6 p-6 sm:p-8">
      <div className="flex flex-col gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Ticket className="size-5" aria-hidden="true" />
        </span>
        <DialogTitle className="font-serif text-2xl font-semibold text-primary">Join a trip</DialogTitle>
        <DialogDescription className="text-base leading-relaxed text-muted-foreground">
          Enter the six-character code your friend shared, or paste the whole invite link.
        </DialogDescription>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor={`${id}-code`}>Invite code or link</FieldLabel>
          <Input
            id={`${id}-code`}
            name="inviteCode"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError(undefined)
              setNotice(undefined)
            }}
            placeholder="e.g. RJ24XQ"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={200}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-${error ? 'error' : 'hint'}`}
            className="h-13 rounded-xl bg-card px-4 font-mono text-lg tracking-[0.25em] uppercase placeholder:tracking-normal placeholder:normal-case md:text-lg"
          />
          {error ? (
            <FieldError id={`${id}-error`}>{error}</FieldError>
          ) : (
            <FieldDescription id={`${id}-hint`}>Letters and numbers only — dashes are fine.</FieldDescription>
          )}
        </Field>

        <div aria-live="polite">
          {notice && (
            <p className="flex gap-2.5 rounded-xl bg-secondary/70 p-3.5 text-sm leading-relaxed text-secondary-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {notice}
            </p>
          )}
        </div>

        <Button type="submit" size="touch" className="h-12 text-base" disabled={pending}>
          {pending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : null}
          {pending ? 'Finding your trip…' : 'Find my trip'}
          {!pending && <ArrowRight data-icon="inline-end" aria-hidden="true" />}
        </Button>
      </form>
    </div>
  )
}
