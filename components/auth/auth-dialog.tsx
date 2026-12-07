'use client'

import { CheckCircle2, Info, Loader2, Ticket, XCircle } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { LogoMark } from '@/components/brand/logo'
import { PasswordInput } from '@/components/shared/password-input'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { authService, type AuthResult } from '@/lib/auth/auth-service'
import {
  checkTripSplitIdAvailability,
  markRecentSignup,
  rememberPreferredTripSplitId,
  type TripSplitIdAvailabilityResult,
} from '@/lib/data/user-profile-repository'
import { normalizeTripSplitHandle, validateTripSplitId } from '@/lib/trips/user-id'
import {
  PASSWORD_MIN_LENGTH,
  validateEmail,
  validateSignIn,
  validateSignUp,
  type FieldErrors,
} from '@/lib/validation/auth'
import { cn } from '@/lib/utils'

export type AuthMode = 'signup' | 'login' | 'reset'

type FieldName = 'fullName' | 'tripSplitId' | 'email' | 'password' | 'confirmPassword'

const COPY: Record<AuthMode, { title: string; description: string; submit: string; pending: string }> = {
  signup: {
    title: 'Create your account',
    description: 'One account for every trip — plan routes, log expenses and settle up with your group.',
    submit: 'Create account',
    pending: 'Creating account…',
  },
  login: {
    title: 'Welcome back',
    description: 'Log in to pick up where your group left off.',
    submit: 'Log in',
    pending: 'Logging in…',
  },
  reset: {
    title: 'Reset your password',
    description: 'Enter the email you signed up with and we’ll send a reset link.',
    submit: 'Send reset link',
    pending: 'Sending…',
  },
}

interface AuthDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: AuthMode
  onModeChange: (mode: AuthMode) => void
  inviteCode?: string
  onSuccess?: () => void
}

export function AuthDialog({ open, onOpenChange, mode, onModeChange, inviteCode, onSuccess }: AuthDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-full translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-t-3xl rounded-b-none p-0',
          'sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl',
        )}
      >
        {/* Keyed by mode so each form starts clean when switching. */}
        <AuthForm key={mode} mode={mode} onModeChange={onModeChange} inviteCode={inviteCode} onSuccess={onSuccess} />
      </DialogContent>
    </Dialog>
  )
}

function AuthForm({
  mode,
  onModeChange,
  inviteCode,
  onSuccess,
}: Omit<AuthDialogProps, 'open' | 'onOpenChange'>) {
  const id = useId()
  const [values, setValues] = useState({ fullName: '', tripSplitId: '', email: '', password: '', confirmPassword: '' })
  const [errors, setErrors] = useState<FieldErrors<FieldName>>({})
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<AuthResult | null>(null)
  const [checkingId, setCheckingId] = useState(false)
  const [availability, setAvailability] = useState<TripSplitIdAvailabilityResult | null>(null)
  const copy = COPY[mode]

  const trimmedTripSplitId = values.tripSplitId.trim()
  const normalizedTripSplitId = normalizeTripSplitHandle(trimmedTripSplitId)

  // Live debounced pre-signup availability check against zero-PII handleClaims/{handle}.
  useEffect(() => {
    if (mode !== 'signup' || !trimmedTripSplitId) {
      setCheckingId(false)
      setAvailability(null)
      return
    }

    const validationError = validateTripSplitId(trimmedTripSplitId)
    if (validationError) {
      setCheckingId(false)
      setAvailability({
        available: false,
        status: 'invalid',
        handle: normalizedTripSplitId,
        tripSplitId: normalizedTripSplitId ? `@${normalizedTripSplitId}` : '',
        message: validationError,
      })
      return
    }

    let cancelled = false
    setCheckingId(true)
    const timer = window.setTimeout(() => {
      void checkTripSplitIdAvailability(trimmedTripSplitId).then((check) => {
        if (cancelled) return
        setCheckingId(false)
        setAvailability(check)
        if (check.status === 'taken') {
          setErrors((prev) => ({ ...prev, tripSplitId: check.message }))
        } else {
          setErrors((prev) => (prev.tripSplitId ? { ...prev, tripSplitId: undefined } : prev))
        }
      })
    }, 350)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [mode, trimmedTripSplitId, normalizedTripSplitId])

  const update = (field: FieldName) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setValues((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
    if (field === 'tripSplitId') setAvailability(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResult(null)

    const nextErrors: FieldErrors<FieldName> =
      mode === 'signup'
        ? {
            ...validateSignUp(values),
            tripSplitId: trimmedTripSplitId ? validateTripSplitId(trimmedTripSplitId) : undefined,
          }
        : mode === 'login'
          ? validateSignIn(values)
          : { email: validateEmail(values.email) }

    const firstInvalid = (Object.keys(nextErrors) as FieldName[]).find((key) => nextErrors[key])
    setErrors(nextErrors)
    if (firstInvalid) {
      document.getElementById(`${id}-${firstInvalid}`)?.focus()
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signup' && trimmedTripSplitId) {
        // Re-verify availability if not already confirmed for the exact normalized handle.
        const currentCheck =
          availability && availability.handle === normalizedTripSplitId
            ? availability
            : await checkTripSplitIdAvailability(trimmedTripSplitId)
        setAvailability(currentCheck)

        if (currentCheck.status === 'taken' || currentCheck.status === 'invalid') {
          setErrors((prev) => ({
            ...prev,
            tripSplitId:
              currentCheck.message ?? 'That TripSplit ID is not available. Choose another or leave blank.',
          }))
          document.getElementById(`${id}-tripSplitId`)?.focus()
          return
        }

        rememberPreferredTripSplitId(trimmedTripSplitId)
      }

      const email = values.email.trim()
      if (mode === 'signup') {
        markRecentSignup(trimmedTripSplitId || undefined)
      }
      const response =
        mode === 'signup'
          ? await authService.signUp({ fullName: values.fullName.trim(), email, password: values.password })
          : mode === 'login'
            ? await authService.signIn({ email, password: values.password })
            : await authService.sendPasswordReset(email)
      if (response.ok && mode !== 'reset') {
        onSuccess?.()
      } else {
        setResult(response)
      }
    } catch {
      setResult({ ok: false, code: 'unknown', message: 'Something went wrong. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const fieldProps = (field: FieldName) => ({
    id: `${id}-${field}`,
    name: field,
    value: values[field],
    onChange: update(field),
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${id}-${field}-error` : undefined,
    disabled: submitting,
    className: 'h-12 rounded-xl bg-background px-4 text-base md:text-[0.9375rem]',
  })

  const errorFor = (field: FieldName) =>
    errors[field] ? (
      <FieldError id={`${id}-${field}-error`}>{errors[field]}</FieldError>
    ) : null

  const idTaken =
    mode === 'signup' &&
    Boolean(trimmedTripSplitId) &&
    availability?.handle === normalizedTripSplitId &&
    availability.status === 'taken'

  return (
    <div className="flex flex-col gap-6 p-6 sm:p-8">
      <DialogHeader className="items-start gap-3 text-left">
        <LogoMark className="size-10" />
        <div className="flex flex-col gap-1.5">
          <DialogTitle className="font-serif text-2xl font-semibold text-primary text-balance">
            {copy.title}
          </DialogTitle>
          <DialogDescription className="text-[0.9375rem] leading-relaxed text-muted-foreground">
            {copy.description}
          </DialogDescription>
        </div>
      </DialogHeader>

      {mode !== 'reset' && (
        <div role="group" aria-label="Account" className="grid grid-cols-2 rounded-full bg-muted p-1">
          {(['signup', 'login'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => onModeChange(option)}
              className={cn(
                'h-10 rounded-full text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                mode === option
                  ? 'bg-card text-primary shadow-soft'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option === 'signup' ? 'Sign up' : 'Log in'}
            </button>
          ))}
        </div>
      )}

      {inviteCode && mode !== 'reset' && (
        <p className="flex items-start gap-3 rounded-2xl bg-secondary p-4 text-sm leading-relaxed text-secondary-foreground">
          <Ticket className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            You&apos;re joining with code{' '}
            <span className="font-semibold tracking-widest">{inviteCode}</span>. Sign up or log in to continue.
          </span>
        </p>
      )}

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
        <FieldGroup className="gap-5">
          {mode === 'signup' && (
            <>
              <Field data-invalid={!!errors.fullName}>
                <FieldLabel htmlFor={`${id}-fullName`}>Full name</FieldLabel>
                <Input {...fieldProps('fullName')} autoComplete="name" placeholder="Riya Sen" />
                {errorFor('fullName')}
              </Field>

              <Field data-invalid={!!errors.tripSplitId || idTaken}>
                <FieldLabel htmlFor={`${id}-tripSplitId`}>TripSplit ID (optional)</FieldLabel>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-mono text-sm font-semibold text-muted-foreground"
                  >
                    @
                  </span>
                  <Input
                    {...fieldProps('tripSplitId')}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="riya_7m2q"
                    className="h-12 rounded-xl bg-background pr-10 pl-8 font-mono text-base md:text-[0.9375rem]"
                  />
                  {trimmedTripSplitId && (
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
                      {checkingId ? (
                        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
                      ) : availability?.handle === normalizedTripSplitId && availability.status === 'available' ? (
                        <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                      ) : availability?.handle === normalizedTripSplitId &&
                        (availability.status === 'taken' || availability.status === 'invalid') ? (
                        <XCircle className="size-4 text-destructive" aria-hidden="true" />
                      ) : null}
                    </span>
                  )}
                </div>

                {checkingId && (
                  <p role="status" className="text-xs text-muted-foreground">
                    Checking availability for @{normalizedTripSplitId}…
                  </p>
                )}

                {!checkingId &&
                  !errors.tripSplitId &&
                  availability?.handle === normalizedTripSplitId &&
                  availability.status === 'available' && (
                    <p role="status" className="text-xs font-medium text-primary">
                      {availability.tripSplitId} is available.
                    </p>
                  )}

                {!checkingId &&
                  !errors.tripSplitId &&
                  availability?.handle === normalizedTripSplitId &&
                  availability.status === 'unverified' && (
                    <p role="status" className="text-xs leading-relaxed text-muted-foreground">
                      {availability.message}
                    </p>
                  )}

                {!checkingId && !errors.tripSplitId && !availability && (
                  <FieldDescription>
                    Friends can find and invite you with this ID instead of your email. Leave blank to auto-generate.
                  </FieldDescription>
                )}

                {errorFor('tripSplitId')}
              </Field>
            </>
          )}

          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
            <Input
              {...fieldProps('email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
            {errorFor('email')}
          </Field>

          {mode !== 'reset' && (
            <Field data-invalid={!!errors.password}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={`${id}-password`}>Password</FieldLabel>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => onModeChange('reset')}
                    className="rounded text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <PasswordInput
                {...fieldProps('password')}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              />
              {mode === 'signup' && !errors.password && (
                <FieldDescription>
                  At least {PASSWORD_MIN_LENGTH} characters, with a letter and a number.
                </FieldDescription>
              )}
              {errorFor('password')}
            </Field>
          )}

          {mode === 'signup' && (
            <Field data-invalid={!!errors.confirmPassword}>
              <FieldLabel htmlFor={`${id}-confirmPassword`}>Confirm password</FieldLabel>
              <PasswordInput {...fieldProps('confirmPassword')} autoComplete="new-password" />
              {errorFor('confirmPassword')}
            </Field>
          )}
        </FieldGroup>

        {result?.ok && mode === 'reset' && (
          <p role="status" className="rounded-2xl border border-primary/15 bg-secondary p-4 text-sm leading-relaxed text-secondary-foreground">
            {result.message ?? 'Password reset instructions have been sent.'}
          </p>
        )}

        {result && !result.ok && (
          <p
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-border bg-muted p-4 text-sm leading-relaxed text-foreground"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            {result.message}
          </p>
        )}

        <Button type="submit" size="touch" disabled={submitting || checkingId || idTaken} className="w-full">
          {submitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
          {submitting ? copy.pending : copy.submit}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {mode === 'signup' && (
          <>
            Already have an account?{' '}
            <SwitchLink onClick={() => onModeChange('login')}>Log in</SwitchLink>
          </>
        )}
        {mode === 'login' && (
          <>
            New to TripSplit? <SwitchLink onClick={() => onModeChange('signup')}>Create an account</SwitchLink>
          </>
        )}
        {mode === 'reset' && (
          <>
            Remembered it? <SwitchLink onClick={() => onModeChange('login')}>Back to log in</SwitchLink>
          </>
        )}
      </p>
    </div>
  )
}

function SwitchLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      {children}
    </button>
  )
}
