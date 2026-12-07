'use client'

import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import type { TravelMode, TripSegmentDraft, TripStopDraft } from '@/lib/types/trip'
import { cn } from '@/lib/utils'

interface StepRouteProps {
  stops: TripStopDraft[]
  segments: TripSegmentDraft[]
  stopErrors: Record<string, string>
  onUpdateStop: (stopId: string, patch: Partial<TripStopDraft>) => void
  onInsertAfter: (afterIndex: number) => void
  onRemoveStop: (index: number) => void
  onMoveStop: (fromIndex: number, toIndex: number) => void
  onChangeSegmentMode: (segmentId: string, mode: TravelMode) => void
}

const MODE_KEYS = Object.keys(TRAVEL_MODES) as TravelMode[]

export function StepRoute({
  stops,
  segments,
  stopErrors,
  onUpdateStop,
  onInsertAfter,
  onRemoveStop,
  onMoveStop,
  onChangeSegmentMode,
}: StepRouteProps) {
  const [expandedStopId, setExpandedStopId] = useState<string | null>(null)

  const toggleDetails = (stopId: string) => {
    setExpandedStopId((prev) => (prev === stopId ? null : stopId))
  }

  return (
    <section aria-labelledby="step-route-title" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-coral-ink">Chapter 2 · Build your route</p>
        <h1 id="step-route-title" className="font-serif text-3xl leading-tight font-semibold text-primary sm:text-4xl">
          Map your stops &amp; how you&apos;ll travel.
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Add intermediate stops anywhere along the way, reorder them, and pick the transport for each leg.
        </p>
      </div>

      <ol className="relative flex flex-col">
        {stops.map((stop, index) => {
          const isOrigin = index === 0
          const isDestination = index === stops.length - 1
          const isIntermediate = !isOrigin && !isDestination
          const isExpanded = expandedStopId === stop.id
          const error = stopErrors[stop.id]
          const segment = segments[index]
          const hasMeta = Boolean(stop.arrivalAt || stop.departureAt || stop.stayDuration || stop.notes)

          return (
            <li key={stop.id} className="relative flex flex-col">
              {/* Stop Card */}
              <div className="relative flex gap-3.5 sm:gap-4">
                {/* Timeline rail + marker */}
                <div className="flex flex-col items-center pt-4">
                  <span
                    className={cn(
                      'relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold shadow-soft',
                      isOrigin
                        ? 'bg-primary text-primary-foreground'
                        : isDestination
                          ? 'bg-coral text-forest'
                          : 'border border-border bg-secondary text-primary',
                    )}
                  >
                    {isOrigin ? 'A' : isDestination ? 'B' : index}
                  </span>
                  {!isDestination && (
                    <span aria-hidden="true" className="mt-1 w-px flex-1 bg-border" />
                  )}
                </div>

                {/* Card body */}
                <div
                  className={cn(
                    'flex min-w-0 flex-1 flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft transition-colors',
                    error ? 'border-destructive' : 'border-border',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow flex items-center gap-1.5 text-muted-foreground">
                      <MapPin className="size-3.5 text-coral-ink" aria-hidden="true" />
                      {isOrigin ? 'Origin' : isDestination ? 'Destination' : `Stop ${index}`}
                    </span>

                    <div className="flex items-center gap-1">
                      {isIntermediate && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index <= 1}
                            onClick={() => onMoveStop(index, index - 1)}
                            aria-label={`Move ${stop.name || `stop ${index}`} up`}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index >= stops.length - 2}
                            onClick={() => onMoveStop(index, index + 1)}
                            aria-label={`Move ${stop.name || `stop ${index}`} down`}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => onRemoveStop(index)}
                            aria-label={`Remove ${stop.name || `stop ${index}`}`}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Input
                      value={stop.name}
                      onChange={(e) => onUpdateStop(stop.id, { name: e.target.value })}
                      placeholder={
                        isOrigin
                          ? 'Starting city'
                          : isDestination
                            ? 'Final destination'
                            : 'e.g. Manali, Keylong, Pushkar…'
                      }
                      aria-label={
                        isOrigin ? 'Starting location' : isDestination ? 'Final destination' : `Stop ${index} name`
                      }
                      aria-invalid={error ? true : undefined}
                      className="h-11 rounded-xl bg-background px-3.5 text-base font-medium"
                    />
                    {error && (
                      <p role="alert" className="text-xs font-medium text-destructive">
                        {error}
                      </p>
                    )}
                  </div>

                  {/* Timings & notes toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDetails(stop.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      {isExpanded ? 'Hide timings & notes' : hasMeta ? 'Edit timings & notes' : 'Add timings & notes'}
                      {isExpanded ? (
                        <ChevronUp className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="size-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {!isExpanded && hasMeta && (
                      <span className="truncate text-xs text-muted-foreground">
                        {[stop.stayDuration, stop.notes].filter(Boolean).join(' · ') || 'Timings set'}
                      </span>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                        Planned arrival
                        <Input
                          type="datetime-local"
                          value={stop.arrivalAt ?? ''}
                          onChange={(e) => onUpdateStop(stop.id, { arrivalAt: e.target.value })}
                          className="h-10 rounded-xl bg-background px-3 text-sm text-foreground"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                        Planned departure
                        <Input
                          type="datetime-local"
                          value={stop.departureAt ?? ''}
                          onChange={(e) => onUpdateStop(stop.id, { departureAt: e.target.value })}
                          className="h-10 rounded-xl bg-background px-3 text-sm text-foreground"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                        Duration of stay
                        <Input
                          value={stop.stayDuration ?? ''}
                          onChange={(e) => onUpdateStop(stop.id, { stayDuration: e.target.value })}
                          placeholder="e.g. 2 nights, 5 hours"
                          maxLength={60}
                          className="h-10 rounded-xl bg-background px-3 text-sm text-foreground"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
                        Stop notes
                        <textarea
                          rows={2}
                          maxLength={240}
                          value={stop.notes ?? ''}
                          onChange={(e) => onUpdateStop(stop.id, { notes: e.target.value })}
                          placeholder="Stay area, must-eat spot, or pickup point…"
                          className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Segment Connector between stop[index] -> stop[index + 1] */}
              {!isDestination && segment && (
                <div className="relative flex gap-3.5 py-3 sm:gap-4">
                  <div className="flex w-8 shrink-0 justify-center">
                    <span aria-hidden="true" className="w-px bg-border" />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-2xl border border-dashed border-border bg-muted/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Leg {index + 1}:{' '}
                        <span className="text-foreground">{stop.name.trim() || 'Origin'}</span>
                        {' → '}
                        <span className="text-foreground">{stops[index + 1]?.name.trim() || 'Next stop'}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => onInsertAfter(index)}
                        className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary shadow-soft transition-colors hover:bg-secondary"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Insert stop
                      </button>
                    </div>

                    <div
                      role="group"
                      aria-label={`Transport mode for leg ${index + 1}`}
                      className="flex flex-wrap gap-1.5"
                    >
                      {MODE_KEYS.map((modeKey) => {
                        const mode = TRAVEL_MODES[modeKey]
                        const Icon = mode.icon
                        const selected = segment.mode === modeKey
                        return (
                          <button
                            key={modeKey}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onChangeSegmentMode(segment.id, modeKey)}
                            className={cn(
                              'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                              selected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                            )}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                            <span>{mode.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={() => onInsertAfter(Math.max(0, stops.length - 2))}
        className="w-full border-dashed text-primary sm:w-fit"
      >
        <Plus data-icon="inline-start" aria-hidden="true" />
        Add another stop
      </Button>
    </section>
  )
}
