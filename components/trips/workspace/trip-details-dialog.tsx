'use client'

import { Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SUPPORTED_CURRENCIES } from '@/lib/validation/trip'
import type { CreateTripInput } from '@/lib/types/trip'

const inputClass = 'h-10 rounded-xl border-border bg-background text-sm'
const labelClass = 'mb-1.5 block text-xs font-medium text-muted-foreground'

export function TripDetailsDialog({
  trip,
  version = '',
  onSave,
  currencyLocked = false,
  saving = false,
}: {
  trip: CreateTripInput
  version?: string
  onSave: (trip: CreateTripInput, expectedVersion: string) => void | Promise<void>
  currencyLocked?: boolean
  saving?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(trip.name)
  const [origin, setOrigin] = useState(trip.origin)
  const [destination, setDestination] = useState(trip.destination)
  const [startDate, setStartDate] = useState(trip.startDate)
  const [endDate, setEndDate] = useState(trip.endDate)
  const [baseCurrency, setBaseCurrency] = useState(trip.baseCurrency)
  const [description, setDescription] = useState(trip.description ?? '')
  const [error, setError] = useState('')
  const [editingVersion, setEditingVersion] = useState(version)

  function openEditor() {
    setName(trip.name)
    setOrigin(trip.origin)
    setDestination(trip.destination)
    setStartDate(trip.startDate)
    setEndDate(trip.endDate)
    setBaseCurrency(trip.baseCurrency)
    setDescription(trip.description ?? '')
    setEditingVersion(version)
    setError('')
    setOpen(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim().length < 2) {
      setError('Trip name must contain at least two characters.')
      return
    }
    if (!origin.trim() || !destination.trim()) {
      setError('Add both a starting point and a final destination.')
      return
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError('Choose valid travel dates. The return date cannot be earlier than departure.')
      return
    }

    const stops = [...trip.stops]
    if (stops.length > 0) {
      stops[0] = { ...stops[0], name: origin.trim() }
      stops[stops.length - 1] = { ...stops[stops.length - 1], name: destination.trim() }
    }

    setError('')
    try {
      await onSave({
        ...trip,
        name: name.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        startDate,
        endDate,
        baseCurrency: currencyLocked ? trip.baseCurrency : baseCurrency,
        description: description.trim() || undefined,
        stops,
      }, editingVersion)
      setOpen(false)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Trip details could not be saved. Refresh and try again.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving) setOpen(nextOpen) }}>
      <Button type="button" variant="outline" size="touch" onClick={openEditor}>
        <Pencil data-icon="inline-start" aria-hidden="true" />
        Edit trip details
      </Button>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit trip details</DialogTitle>
          <DialogDescription>
            Update the basics of your journey. Changing the route endpoints also updates the first and final itinerary stops.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="workspace-trip-name">Trip name</label>
            <Input id="workspace-trip-name" className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="workspace-trip-origin">Starting point</label>
              <Input id="workspace-trip-origin" className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="workspace-trip-destination">Final destination</label>
              <Input id="workspace-trip-destination" className={inputClass} value={destination} onChange={(event) => setDestination(event.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="workspace-trip-start">Departure date</label>
              <Input id="workspace-trip-start" type="date" className={inputClass} value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="workspace-trip-end">Return date</label>
              <Input id="workspace-trip-end" type="date" className={inputClass} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="workspace-trip-currency">Base currency</label>
            <select
              id="workspace-trip-currency"
              disabled={currencyLocked}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              value={baseCurrency}
              onChange={(event) => setBaseCurrency(event.target.value)}
            >
              {SUPPORTED_CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>{currency.code} · {currency.label}</option>
              ))}
            </select>
            {currencyLocked && <p className="mt-1.5 text-xs text-muted-foreground">Trip currency is fixed after the trip is created.</p>}
          </div>

          <div>
            <label className={labelClass} htmlFor="workspace-trip-description">Trip notes (optional)</label>
            <textarea id="workspace-trip-description" className="min-h-20 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What should everyone know about this trip?" />
          </div>

          {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save trip details'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
