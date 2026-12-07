'use client'

import { Check, ImagePlus } from 'lucide-react'
import Image from 'next/image'
import { useId } from 'react'

import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { COVER_PRESETS } from '@/lib/trips/create-trip'
import type { CreateTripDraft } from '@/lib/types/trip'
import { cn } from '@/lib/utils'
import type { FieldErrors } from '@/lib/validation/auth'
import { SUPPORTED_CURRENCIES, type StepOneField } from '@/lib/validation/trip'

interface StepBasicsProps {
  draft: CreateTripDraft
  errors: FieldErrors<StepOneField>
  onChange: (patch: Partial<CreateTripDraft>) => void
  onClearError: (field: StepOneField) => void
}

export function StepBasics({ draft, errors, onChange, onClearError }: StepBasicsProps) {
  const id = useId()

  const inputClass = 'h-12 rounded-xl bg-card px-4 text-base md:text-[0.9375rem]'

  return (
    <section aria-labelledby="step-basics-title" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-coral-ink">Chapter 1 · The basics</p>
        <h1 id="step-basics-title" className="font-serif text-3xl leading-tight font-semibold text-primary sm:text-4xl">
          Name the journey &amp; set the dates.
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Start with the essentials. You can refine stops, timings, and notes as your group plans.
        </p>
      </div>

      <FieldGroup className="gap-5 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor={`${id}-name`}>Trip name</FieldLabel>
          <Input
            id={`${id}-name`}
            name="name"
            value={draft.name}
            onChange={(e) => {
              onChange({ name: e.target.value })
              onClearError('name')
            }}
            placeholder="e.g. Ladakh Roadtrip"
            maxLength={80}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            className={inputClass}
          />
          {errors.name && <FieldError id={`${id}-name-error`}>{errors.name}</FieldError>}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.origin}>
            <FieldLabel htmlFor={`${id}-origin`}>Starting location</FieldLabel>
            <Input
              id={`${id}-origin`}
              name="origin"
              value={draft.origin}
              onChange={(e) => {
                onChange({ origin: e.target.value })
                onClearError('origin')
              }}
              placeholder="e.g. Chandigarh"
              maxLength={80}
              aria-invalid={errors.origin ? true : undefined}
              aria-describedby={errors.origin ? `${id}-origin-error` : undefined}
              className={inputClass}
            />
            {errors.origin && <FieldError id={`${id}-origin-error`}>{errors.origin}</FieldError>}
          </Field>

          <Field data-invalid={!!errors.destination}>
            <FieldLabel htmlFor={`${id}-destination`}>Final destination</FieldLabel>
            <Input
              id={`${id}-destination`}
              name="destination"
              value={draft.destination}
              onChange={(e) => {
                onChange({ destination: e.target.value })
                onClearError('destination')
              }}
              placeholder="e.g. Leh"
              maxLength={80}
              aria-invalid={errors.destination ? true : undefined}
              aria-describedby={errors.destination ? `${id}-destination-error` : undefined}
              className={inputClass}
            />
            {errors.destination && <FieldError id={`${id}-destination-error`}>{errors.destination}</FieldError>}
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.startDate}>
            <FieldLabel htmlFor={`${id}-startDate`}>Departure date</FieldLabel>
            <Input
              id={`${id}-startDate`}
              name="startDate"
              type="date"
              value={draft.startDate}
              onChange={(e) => {
                onChange({ startDate: e.target.value })
                onClearError('startDate')
                onClearError('endDate')
              }}
              aria-invalid={errors.startDate ? true : undefined}
              aria-describedby={errors.startDate ? `${id}-startDate-error` : undefined}
              className={inputClass}
            />
            {errors.startDate && <FieldError id={`${id}-startDate-error`}>{errors.startDate}</FieldError>}
          </Field>

          <Field data-invalid={!!errors.endDate}>
            <FieldLabel htmlFor={`${id}-endDate`}>Return date</FieldLabel>
            <Input
              id={`${id}-endDate`}
              name="endDate"
              type="date"
              min={draft.startDate || undefined}
              value={draft.endDate}
              onChange={(e) => {
                onChange({ endDate: e.target.value })
                onClearError('endDate')
              }}
              aria-invalid={errors.endDate ? true : undefined}
              aria-describedby={errors.endDate ? `${id}-endDate-error` : undefined}
              className={inputClass}
            />
            {errors.endDate && <FieldError id={`${id}-endDate-error`}>{errors.endDate}</FieldError>}
          </Field>
        </div>

        <Field data-invalid={!!errors.baseCurrency}>
          <FieldLabel htmlFor={`${id}-currency`}>Base currency</FieldLabel>
          <select
            id={`${id}-currency`}
            name="baseCurrency"
            value={draft.baseCurrency}
            onChange={(e) => {
              onChange({ baseCurrency: e.target.value })
              onClearError('baseCurrency')
            }}
            className="h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[0.9375rem]"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol}) — {c.label}
              </option>
            ))}
          </select>
          <FieldDescription>Expenses and final settlements are summarised in this currency.</FieldDescription>
          {errors.baseCurrency && <FieldError id={`${id}-currency-error`}>{errors.baseCurrency}</FieldError>}
        </Field>

        <Field>
          <FieldLabel htmlFor={`${id}-description`}>
            Trip notes <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <textarea
            id={`${id}-description`}
            name="description"
            rows={3}
            maxLength={300}
            value={draft.description}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder="A quick note for the group — vibe, pace, or things not to miss."
            className="w-full rounded-xl border border-input bg-card px-4 py-3 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[0.9375rem]"
          />
        </Field>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              <ImagePlus className="size-4 text-muted-foreground" aria-hidden="true" />
              Journal cover <span className="font-normal text-muted-foreground">(optional)</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {COVER_PRESETS.map((preset) => {
              const selected = draft.cover?.presetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange({ cover: { src: preset.src, alt: preset.alt, presetId: preset.id } })}
                  className={cn(
                    'group relative overflow-hidden rounded-2xl border text-left transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                    selected
                      ? 'border-primary ring-2 ring-primary/30'
                      : 'border-border hover:border-primary/40',
                  )}
                >
                  <div className="relative aspect-[16/10] w-full">
                    <Image
                      src={preset.src}
                      alt={preset.alt}
                      fill
                      sizes="(min-width: 640px) 180px, 45vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-forest/80 via-forest/15 to-transparent"
                    />
                    {selected && (
                      <span className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-ivory text-forest shadow-soft">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                    )}
                    <span className="absolute right-2.5 bottom-2 left-2.5 truncate text-xs font-medium text-ivory">
                      {preset.label}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </FieldGroup>
    </section>
  )
}
