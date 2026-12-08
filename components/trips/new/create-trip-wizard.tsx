'use client'

import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import { Logo } from '@/components/brand/logo'
import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { StepBasics } from '@/components/trips/new/step-basics'
import { StepInvites } from '@/components/trips/new/step-invites'
import { StepProgress, type WizardStage } from '@/components/trips/new/step-progress'
import { StepRoute } from '@/components/trips/new/step-route'
import { TripJournalPreview } from '@/components/trips/new/trip-journal-preview'
import { TripReview } from '@/components/trips/new/trip-review'
import { Button } from '@/components/ui/button'
import { sendTripInvitation } from '@/lib/data/invitation-service'
import { tripService } from '@/lib/data/trip-service'
import {
  createInitialTripDraft,
  insertStopAfter,
  moveIntermediateStop,
  removeStopAt,
  syncRouteEndpoints,
  toCreateTripInput,
} from '@/lib/trips/create-trip'
import type { DashboardUser } from '@/lib/types/dashboard'
import type { PublicUserProfile } from '@/lib/types/invitation'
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
  const { authUser, userProfile, authLoading, openAuth } = useAuthDialog()
  const activeDisplayName = userProfile?.displayName || authUser?.displayName || 'TripSplit traveller'
  const activeCreator: DashboardUser = authUser
    ? {
        id: authUser.uid,
        displayName: activeDisplayName,
        firstName: activeDisplayName.split(/\s+/)[0] || 'Traveller',
        email: '',
      }
    : creator
  const hasLiveAccount = Boolean(authUser)
  const [draft, setDraft] = useState<CreateTripDraft>(() => createInitialTripDraft())
  const [selectedInvitees, setSelectedInvitees] = useState<PublicUserProfile[]>([])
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
        if (result.code === 'unauthenticated') openAuth('login')
        return
      }
      if (result.source === 'live' && selectedInvitees.length > 0) {
        const inviteResults = await Promise.all(
          selectedInvitees.map((profile) => sendTripInvitation(result.tripId, profile)),
        )
        const failedCount = inviteResults.filter((inviteResult) => !inviteResult.ok).length
        const sentCount = inviteResults.length - failedCount

        if (sentCount > 0) {
          toast.success(`${sentCount} invitation${sentCount === 1 ? '' : 's'} sent successfully.`)
        }
        if (failedCount > 0) {
          toast.error(
            `${failedCount} invitation${failedCount === 1 ? '' : 's'} could not be sent. You can retry from the People tab.`,
          )
        }
      }
      router.push(`/trips/${encodeURIComponent(result.tripId)}`)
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
                selectedInvitees={selectedInvitees}
                onAddInvitee={(profile) => {
                  setSelectedInvitees((current) =>
                    current.some((item) => item.uid === profile.uid) ? current : [...current, profile],
                  )
                }}
                onRemoveInvitee={(uid) => {
                  setSelectedInvitees((current) => current.filter((profile) => profile.uid !== uid))
                }}
              />
            )}

            {stage === 'review' && (
              <TripReview
                draft={draft}
                creator={activeCreator}
                isDemo={false}
                submitting={submitting}
                selectedInvitees={selectedInvitees}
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
                <Check data-icon="inline-start" aria-hidden="true" />
              )}
              {submitting ? 'Creating trip…' : 'Create my trip'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
