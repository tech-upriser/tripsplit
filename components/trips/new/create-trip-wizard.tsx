'use client'

import { ArrowLeft, ArrowRight, Loader2, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Logo } from '@/components/brand/logo'
import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { StepBasics } from '@/components/trips/new/step-basics'
import { StepInvites } from '@/components/trips/new/step-invites'
import { StepProgress, type WizardStage } from '@/components/trips/new/step-progress'
import { StepRoute } from '@/components/trips/new/step-route'
import { TripJournalPreview } from '@/components/trips/new/trip-journal-preview'
import { TripReview } from '@/components/trips/new/trip-review'
import { Button } from '@/components/ui/button'
import { tripService } from '@/lib/data/trip-service'
import {
  createInitialTripDraft,
  insertStopAfter,
  moveIntermediateStop,
  nextDraftId,
  removeStopAt,
  syncRouteEndpoints,
  toCreateTripInput,
} from '@/lib/trips/create-trip'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { CreateTripDraft, TravelMode, TripStopDraft } from '@/lib/types/trip'
import type { FieldErrors } from '@/lib/validation/auth'
import { validateRouteStops, validateStepOne, type StepOneField } from '@/lib/validation/trip'

export function CreateTripWizard({
  creator,
  isDemo,
}: {
  creator: DashboardUser
  isDemo: boolean
}) {
  const router = useRouter()
  const { authUser, authLoading } = useAuthDialog()
  const activeCreator: DashboardUser = authUser
    ? {
        id: authUser.uid,
        displayName: authUser.displayName || authUser.email?.split('@')[0] || 'TripSplit traveller',
        firstName: (authUser.displayName || authUser.email?.split('@')[0] || 'traveller').split(/\s+/)[0],
        email: authUser.email || '',
      }
    : creator
  const hasLiveAccount = Boolean(authUser)
  const [draft, setDraft] = useState<CreateTripDraft>(() => createInitialTripDraft())
  const [stage, setStage] = useState<WizardStage>(1)
  const [maxReached, setMaxReached] = useState(1)

  const [stepOneErrors, setStepOneErrors] = useState<FieldErrors<StepOneField>>({})
  const [stopErrors, setStopErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string>()

  const updateBasics = (patch: Partial<CreateTripDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch }
      if (patch.origin !== undefined || patch.destination !== undefined) {
        next.stops = syncRouteEndpoints(prev.stops, next.origin, next.destination)
      }
      return next
    })
  }

  const clearStepOneError = (field: StepOneField) => {
    setStepOneErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))
  }

  const updateStop = (stopId: string, patch: Partial<TripStopDraft>) => {
    setDraft((prev) => {
      const nextStops = prev.stops.map((stop) => (stop.id === stopId ? { ...stop, ...patch } : stop))
      const first = nextStops[0]
      const last = nextStops[nextStops.length - 1]
      return {
        ...prev,
        origin: first ? first.name : prev.origin,
        destination: last ? last.name : prev.destination,
        stops: nextStops,
      }
    })
    setStopErrors((prev) => {
      if (!prev[stopId]) return prev
      const copy = { ...prev }
      delete copy[stopId]
      return copy
    })
  }

  const handleInsertAfter = (afterIndex: number) => {
    setDraft((prev) => {
      const { stops, segments } = insertStopAfter(prev.stops, prev.segments, afterIndex)
      return { ...prev, stops, segments }
    })
  }

  const handleRemoveStop = (index: number) => {
    setDraft((prev) => {
      const targetId = prev.stops[index]?.id
      const { stops, segments } = removeStopAt(prev.stops, prev.segments, index)
      if (targetId) {
        setStopErrors((errs) => {
          if (!errs[targetId]) return errs
          const copy = { ...errs }
          delete copy[targetId]
          return copy
        })
      }
      return { ...prev, stops, segments }
    })
  }

  const handleMoveStop = (fromIndex: number, toIndex: number) => {
    setDraft((prev) => {
      const { stops, segments } = moveIntermediateStop(prev.stops, prev.segments, fromIndex, toIndex)
      return { ...prev, stops, segments }
    })
  }

  const handleChangeSegmentMode = (segmentId: string, mode: TravelMode) => {
    setDraft((prev) => ({
      ...prev,
      segments: prev.segments.map((seg) => (seg.id === segmentId ? { ...seg, mode } : seg)),
    }))
  }

  const handleAddInvite = (email: string) => {
    setDraft((prev) => ({
      ...prev,
      invites: [...prev.invites, { id: nextDraftId('inv'), email, status: 'pending-invite' }],
    }))
  }

  const handleRemoveInvite = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      invites: prev.invites.filter((inv) => inv.id !== id),
    }))
  }

  function goToStage(nextStage: WizardStage) {
    setStage(nextStage)
    if (typeof nextStage === 'number') {
      setMaxReached((prev) => Math.max(prev, nextStage))
    } else {
      setMaxReached(3)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleNext() {
    if (stage === 1) {
      const errors = validateStepOne(draft)
      setStepOneErrors(errors)
      if (Object.values(errors).some(Boolean)) return
      setDraft((prev) => ({
        ...prev,
        stops: syncRouteEndpoints(prev.stops, prev.origin.trim(), prev.destination.trim()),
      }))
      goToStage(2)
      return
    }

    if (stage === 2) {
      const errors = validateRouteStops(draft.stops)
      setStopErrors(errors)
      if (Object.keys(errors).length > 0) return
      goToStage(3)
      return
    }

    if (stage === 3) {
      goToStage('review')
    }
  }

  function handlePrevious() {
    if (stage === 2) goToStage(1)
    else if (stage === 3) goToStage(2)
    else if (stage === 'review') goToStage(3)
  }

  async function handleCreateTrip() {
    setSubmitError(undefined)
    setSubmitting(true)
    try {
      const result = await tripService.createTrip(toCreateTripInput(draft), activeCreator)
      if (!result.ok) {
        setSubmitError(result.message)
        return
      }
      if (result.source === 'live') {
        router.push(`/trips/${encodeURIComponent(result.tripId)}`)
      } else {
        router.push(`/trips/${encodeURIComponent(result.tripId)}?preview=demo`)
      }
    } catch {
      setSubmitError('Something went wrong while preparing your trip. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const nextLabel =
    stage === 1
      ? 'Next: Build your route'
      : stage === 2
        ? 'Next: Invite people'
        : 'Review trip'

  return (
    <div className="min-h-dvh bg-background pb-28 lg:pb-16">
      {/* Focused Journal Header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-8">
          <Link
            href="/home"
            aria-label="Back to TripSplit home"
            className="shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {isDemo && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/20 bg-secondary/70 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-secondary-foreground sm:text-xs">
                <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />
                Demo Preview
              </span>
            )}
            <Link
              href="/home"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back to home</span>
              <span className="sm:hidden">Exit</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-6 md:px-8 md:pt-10">
        <StepProgress
          stage={stage}
          maxReached={maxReached}
          onSelectStep={(step) => goToStage(step)}
        />

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-8">
            {stage === 1 && (
              <StepBasics
                draft={draft}
                errors={stepOneErrors}
                onChange={updateBasics}
                onClearError={clearStepOneError}
              />
            )}

            {stage === 2 && (
              <StepRoute
                stops={draft.stops}
                segments={draft.segments}
                stopErrors={stopErrors}
                onUpdateStop={updateStop}
                onInsertAfter={handleInsertAfter}
                onRemoveStop={handleRemoveStop}
                onMoveStop={handleMoveStop}
                onChangeSegmentMode={handleChangeSegmentMode}
              />
            )}

            {stage === 3 && (
              <StepInvites
                creator={activeCreator}
                invites={draft.invites}
                skipInvites={draft.skipInvites}
                onAddInvite={handleAddInvite}
                onRemoveInvite={handleRemoveInvite}
                onToggleSkip={(skip) => setDraft((prev) => ({ ...prev, skipInvites: skip }))}
              />
            )}

            {stage === 'review' && (
              <TripReview
                draft={draft}
                creator={creator}
                isDemo={!hasLiveAccount && isDemo}
                submitting={submitting}
                submitError={submitError}
                onEditStep={(step) => goToStage(step)}
                onSubmit={handleCreateTrip}
              />
            )}

            {/* Desktop inline navigation bar (Stages 1–3) */}
            {stage !== 'review' && (
              <div className="hidden items-center justify-between gap-4 border-t border-border pt-6 lg:flex">
                {stage > 1 ? (
                  <Button type="button" variant="outline" size="touch" onClick={handlePrevious} className="text-primary">
                    <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                    Previous
                  </Button>
                ) : (
                  <span />
                )}

                <Button type="button" size="touch" onClick={handleNext} className="px-6">
                  {nextLabel}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            )}

            {stage === 'review' && (
              <div className="hidden lg:flex">
                <Button type="button" variant="outline" size="touch" onClick={handlePrevious} className="text-primary">
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  Back to invitations
                </Button>
              </div>
            )}
          </div>

          <TripJournalPreview draft={draft} />
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {stage !== 1 && (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={handlePrevious}
              disabled={submitting}
              className="h-12 shrink-0 px-4 text-primary"
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Back
            </Button>
          )}

          {stage !== 'review' ? (
            <Button type="button" size="touch" onClick={handleNext} className="h-12 flex-1">
              {nextLabel}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              size="touch"
              disabled={submitting || authLoading}
              onClick={handleCreateTrip}
              className="h-12 flex-1"
            >
              {submitting ? (
                <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles data-icon="inline-start" aria-hidden="true" />
              )}
              {submitting ? 'Saving trip…' : 'Create my trip'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
