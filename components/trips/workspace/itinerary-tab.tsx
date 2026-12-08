'use client'

import { ArrowDown, ArrowUp, Clock3, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import type { CreateTripInput, TravelMode, TripStop } from '@/lib/types/trip'

const inputClass = 'h-10 rounded-xl border-border bg-background text-sm'
const labelClass = 'mb-1.5 block text-xs font-medium text-muted-foreground'

function toDateTimeLocal(value?: string) {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatStopDate(value?: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function StopEditor({
  stop,
  index,
  isFirst,
  isLast,
  canMoveUp,
  canMoveDown,
  readOnly,
  canEdit,
  saving,
  version,
  onSave,
  onMove,
  onRemove,
}: {
  stop: TripStop
  index: number
  isFirst: boolean
  isLast: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  readOnly: boolean
  canEdit: boolean
  saving: boolean
  version: string
  onSave: (patch: Partial<TripStop>, expectedVersion: string) => void | Promise<void>
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(stop.name)
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [arrivalAt, setArrivalAt] = useState(toDateTimeLocal(stop.arrivalAt))
  const [departureAt, setDepartureAt] = useState(toDateTimeLocal(stop.departureAt))
  const [stayDuration, setStayDuration] = useState(stop.stayDuration ?? '')
  const [modeToNext, setModeToNext] = useState<TravelMode>(stop.modeToNext ?? 'car')
  const [error, setError] = useState('')
  const [editingVersion, setEditingVersion] = useState(version)

  function beginEditing() {
    setName(stop.name)
    setNotes(stop.notes ?? '')
    setArrivalAt(toDateTimeLocal(stop.arrivalAt))
    setDepartureAt(toDateTimeLocal(stop.departureAt))
    setStayDuration(stop.stayDuration ?? '')
    setModeToNext(stop.modeToNext ?? 'car')
    setEditingVersion(version)
    setError('')
    setEditing(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Add a name for this stop.')
      return
    }
    if (arrivalAt && departureAt && departureAt < arrivalAt) {
      setError('Departure cannot be earlier than arrival.')
      return
    }
    setError('')
    try {
      await onSave({
        name: name.trim(),
        notes: notes.trim() || undefined,
        arrivalAt: arrivalAt || undefined,
        departureAt: departureAt || undefined,
        stayDuration: stayDuration.trim() || undefined,
        modeToNext: isLast ? undefined : modeToNext,
      }, editingVersion)
      setEditing(false)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The stop could not be saved. Refresh and try again.')
    }
  }

  return (
    <li className="relative flex gap-3">
      <div className="flex w-8 shrink-0 flex-col items-center">
        <span className="z-10 flex size-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
          {index + 1}
        </span>
        {!isLast && <span className="my-1 w-px flex-1 bg-border" />}
      </div>

      <div className="mb-4 min-w-0 flex-1 rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5">
        {!editing ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-xl font-semibold text-primary">{stop.name}</h3>
                  {isFirst && <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">Start</span>}
                  {isLast && <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">Destination</span>}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {formatStopDate(stop.arrivalAt) && <span className="inline-flex items-center gap-1"><Clock3 className="size-3" /> Arrive {formatStopDate(stop.arrivalAt)}</span>}
                  {formatStopDate(stop.departureAt) && <span>Depart {formatStopDate(stop.departureAt)}</span>}
                  {stop.stayDuration && <span>Stay {stop.stayDuration}</span>}
                </div>
                {stop.notes && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{stop.notes}</p>}
                {!isLast && stop.modeToNext && (
                  <p className="mt-3 inline-flex items-center rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                    {TRAVEL_MODES[stop.modeToNext]?.label ?? stop.modeToNext} to next stop
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" size="icon-sm" variant="ghost" disabled={readOnly || !canEdit || saving} onClick={beginEditing} aria-label={`Edit ${stop.name}`}>
                  <Pencil aria-hidden="true" />
                </Button>
                {!isFirst && !isLast && (
                  <Button type="button" size="icon-sm" variant="ghost" disabled={readOnly || !canEdit || saving} onClick={onRemove} aria-label={`Remove ${stop.name}`}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
            {!isFirst && !isLast && (
              <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                <span className="mr-auto text-xs text-muted-foreground">Reorder stop</span>
                <Button type="button" size="icon-sm" variant="outline" disabled={readOnly || !canEdit || saving || !canMoveUp} onClick={() => onMove(-1)} aria-label={`Move ${stop.name} up`}>
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button type="button" size="icon-sm" variant="outline" disabled={readOnly || !canEdit || saving || !canMoveDown} onClick={() => onMove(1)} aria-label={`Move ${stop.name} down`}>
                  <ArrowDown aria-hidden="true" />
                </Button>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={save} className="space-y-3">
            <div>
              <label className={labelClass} htmlFor={`stop-name-${stop.id}`}>Stop name</label>
              <Input id={`stop-name-${stop.id}`} className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor={`stop-arrival-${stop.id}`}>Arrival</label>
                <Input id={`stop-arrival-${stop.id}`} type="datetime-local" className={inputClass} value={arrivalAt} onChange={(event) => setArrivalAt(event.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor={`stop-departure-${stop.id}`}>Departure</label>
                <Input id={`stop-departure-${stop.id}`} type="datetime-local" className={inputClass} value={departureAt} onChange={(event) => setDepartureAt(event.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor={`stop-stay-${stop.id}`}>Stay duration</label>
                <Input id={`stop-stay-${stop.id}`} className={inputClass} placeholder="e.g. 2 nights" value={stayDuration} onChange={(event) => setStayDuration(event.target.value)} />
              </div>
              {!isLast && (
                <div>
                  <label className={labelClass} htmlFor={`stop-mode-${stop.id}`}>Travel to next stop</label>
                  <select id={`stop-mode-${stop.id}`} className={`h-10 w-full rounded-xl border border-border bg-background px-3 text-sm`} value={modeToNext} onChange={(event) => setModeToNext(event.target.value as TravelMode)}>
                    {Object.entries(TRAVEL_MODES).map(([value, mode]) => <option key={value} value={value}>{mode.label}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className={labelClass} htmlFor={`stop-notes-${stop.id}`}>Notes</label>
              <textarea id={`stop-notes-${stop.id}`} className="min-h-20 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30" placeholder="Add useful details for your group" value={notes} onChange={(event) => setNotes(event.target.value)} />
            </div>
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save stop'}</Button>
            </div>
          </form>
        )}
      </div>
    </li>
  )
}

export function ItineraryTab({
  trip,
  version = '',
  onSaveTrip,
  readOnly = false,
  canEdit = true,
  saving = false,
}: {
  trip: CreateTripInput
  version?: string
  onSaveTrip: (trip: CreateTripInput, expectedVersion: string) => void | Promise<void>
  readOnly?: boolean
  canEdit?: boolean
  saving?: boolean
}) {
  const [newStopName, setNewStopName] = useState('')
  const [newStopError, setNewStopError] = useState('')
  const stops = [...trip.stops].sort((a, b) => a.order - b.order)

  async function updateStop(stopId: string, patch: Partial<TripStop>, expectedVersion: string) {
    const nextStops = stops.map((stop) => stop.id === stopId ? { ...stop, ...patch } : stop)
    await onSaveTrip({
      ...trip,
      origin: nextStops[0]?.name ?? trip.origin,
      destination: nextStops[nextStops.length - 1]?.name ?? trip.destination,
      stops: nextStops.map((stop, order) => ({ ...stop, order })),
    }, expectedVersion)
  }

  async function moveStop(index: number, direction: -1 | 1) {
    const target = index + direction
    if (index <= 0 || index >= stops.length - 1 || target <= 0 || target >= stops.length - 1) return
    const nextStops = [...stops]
    ;[nextStops[index], nextStops[target]] = [nextStops[target], nextStops[index]]
    await onSaveTrip({ ...trip, stops: nextStops.map((stop, order) => ({ ...stop, order })) }, version)
  }

  async function removeStop(index: number) {
    if (index <= 0 || index >= stops.length - 1) return
    const nextStops = stops.filter((_, stopIndex) => stopIndex !== index)
    await onSaveTrip({ ...trip, stops: nextStops.map((stop, order) => ({ ...stop, order })) }, version)
  }

  async function addStop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newStopName.trim()
    if (!name) {
      setNewStopError('Enter a destination or stop name.')
      return
    }
    const nextStops = [...stops]
    const previous = nextStops[nextStops.length - 2]
    nextStops.splice(nextStops.length - 1, 0, {
      id: `stop-${Date.now().toString(36)}`,
      name,
      order: nextStops.length - 1,
      modeToNext: previous?.modeToNext ?? 'car',
    })
    try {
      await onSaveTrip({ ...trip, stops: nextStops.map((stop, order) => ({ ...stop, order })) }, version)
      setNewStopName('')
      setNewStopError('')
    } catch (error) {
      setNewStopError(error instanceof Error ? error.message : 'The stop could not be added.')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      {!canEdit && !readOnly && <p className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">Every active trip member can edit the shared itinerary.</p>}
      {readOnly && <p className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">This trip is read-only. Reopen it to change the itinerary.</p>}
      <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
        <div className="mb-6">
          <p className="eyebrow text-coral-ink">The journey</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Shape your route</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Edit stop details, change the order or add another place along the way. Your start and final destination stay in place.
          </p>
        </div>

        <ol className="flex flex-col">
          {stops.map((stop, index) => (
            <StopEditor
              key={stop.id}
              stop={stop}
              index={index}
              isFirst={index === 0}
              isLast={index === stops.length - 1}
              canMoveUp={index > 1}
              canMoveDown={index < stops.length - 2}
              readOnly={readOnly}
              canEdit={canEdit}
              saving={saving}
              version={version}
              onSave={(patch, expectedVersion) => updateStop(stop.id, patch, expectedVersion)}
              onMove={(direction) => { void moveStop(index, direction).catch((error) => setNewStopError(error instanceof Error ? error.message : 'The route could not be reordered.')) }}
              onRemove={() => { void removeStop(index).catch((error) => setNewStopError(error instanceof Error ? error.message : 'The stop could not be removed.')) }}
            />
          ))}
        </ol>

        <form onSubmit={addStop} className="ml-11 rounded-2xl border border-dashed border-primary/30 bg-secondary/30 p-4">
          <div className="flex items-center gap-2 text-primary">
            <Plus className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">Add a stop</p>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input className={inputClass} value={newStopName} onChange={(event) => setNewStopName(event.target.value)} placeholder="Where should you go next?" aria-label="New stop name" />
            <Button type="submit" className="shrink-0" disabled={readOnly || !canEdit || saving}>{saving ? 'Saving…' : 'Add stop'}</Button>
          </div>
          {newStopError && <p role="alert" className="mt-2 text-xs text-destructive">{newStopError}</p>}
        </form>
      </section>

      <aside className="rounded-[1.5rem] border border-border bg-card p-5 shadow-soft">
        <div className="flex items-center gap-2 text-primary">
          <MapPin className="size-4" aria-hidden="true" />
          <p className="text-sm font-semibold">Route notes</p>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Update stop details, travel modes and notes anytime. Intermediate stops can be reordered or removed while your start and final destination stay anchored.
        </p>
        <div className="mt-4 rounded-xl bg-secondary/60 p-3">
          <p className="text-xs font-semibold text-primary">{stops.length} stops · {Math.max(0, stops.length - 1)} travel legs</p>
          <p className="mt-1 text-xs text-muted-foreground">Trip currency: {trip.baseCurrency}</p>
        </div>
      </aside>
    </div>
  )
}
