import { validateEmail, type FieldErrors } from '@/lib/validation/auth'
import type { CreateTripDraft, TripStopDraft } from '@/lib/types/trip'

export const SUPPORTED_CURRENCIES: { code: string; label: string; symbol: string }[] = [
  { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'AED', label: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
  { code: 'THB', label: 'Thai Baht', symbol: '฿' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
]

export type StepOneField =
  | 'name'
  | 'origin'
  | 'destination'
  | 'startDate'
  | 'endDate'
  | 'baseCurrency'

export function validateStepOne(
  draft: Pick<CreateTripDraft, 'name' | 'origin' | 'destination' | 'startDate' | 'endDate' | 'baseCurrency'>,
): FieldErrors<StepOneField> {
  const errors: FieldErrors<StepOneField> = {}

  const name = draft.name.trim()
  if (!name) errors.name = 'Give your trip a name.'
  else if (name.length < 2) errors.name = 'Trip name must be at least 2 characters.'
  else if (name.length > 80) errors.name = 'Trip name must be 80 characters or fewer.'

  if (!draft.origin.trim()) errors.origin = 'Enter where your journey starts.'
  if (!draft.destination.trim()) errors.destination = 'Enter your final destination.'

  if (!draft.startDate) errors.startDate = 'Choose a departure date.'
  if (!draft.endDate) errors.endDate = 'Choose a return date.'
  if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
    errors.endDate = 'Return date cannot be earlier than departure date.'
  }

  if (!draft.baseCurrency) errors.baseCurrency = 'Select a base currency.'

  return errors
}

export function validateRouteStops(stops: TripStopDraft[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const stop of stops) {
    if (!stop.name.trim()) {
      errors[stop.id] =
        stop.kind === 'origin'
          ? 'Starting location is required.'
          : stop.kind === 'destination'
            ? 'Final destination is required.'
            : 'Enter a stop name or remove this stop.'
    } else if (stop.arrivalAt && stop.departureAt && stop.departureAt < stop.arrivalAt) {
      errors[stop.id] = 'Departure time cannot precede arrival time.'
    }
  }
  return errors
}

export function validateInviteeEmail(rawEmail: string, existingEmails: string[]): string | undefined {
  const baseError = validateEmail(rawEmail)
  if (baseError) return baseError
  const normalized = rawEmail.trim().toLowerCase()
  if (existingEmails.some((email) => email.toLowerCase() === normalized)) {
    return 'That email is already on your invite list.'
  }
  return undefined
}
