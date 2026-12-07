/**
 * Core TripSplit domain types. These mirror the planned Firestore documents
 * (trips/{tripId}, trips/{tripId}/members, /stops, /expenses) so UI and
 * services share one vocabulary.
 */

export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk'

export type MemberRole = 'admin' | 'member'
export type TripMemberStatus = 'joined' | 'left' | 'pending-invite'

export interface TripWorkspaceMember {
  id: string
  name: string
  /** Public @TripSplitID shown to fellow travellers instead of private email. */
  tripSplitId?: string
  /** Legacy/optional email field — not displayed in shared trip UIs. */
  email?: string
  role: MemberRole
  status: TripMemberStatus
  /** ISO timestamp the member joined. Pending invitees do not have this yet. */
  joinedAt?: string
  /** ISO timestamp the member left, if they are a former traveller. */
  leftAt?: string
}

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other'

export type SplitType = 'equal' | 'exact'

export interface TripMember {
  id: string
  name: string
  role: MemberRole
  /** ISO timestamp the member joined the trip. */
  joinedAt: string
  /** ISO timestamp after which the member is inactive, if they left early. */
  leftAt?: string
}

export interface TripStop {
  id: string
  name: string
  /** Sort key; fractional values allow inserting between existing stops. */
  order: number
  arrivalAt?: string
  departureAt?: string
  stayDuration?: string
  notes?: string
  /** Mode used to travel from this stop to the next one. */
  modeToNext?: TravelMode
}

export interface Trip {
  id: string
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  baseCurrency: string
  status: 'active' | 'closed'
}

export interface TripCoverPreset {
  id: string
  label: string
  src: string
  alt: string
}

export interface TripCover {
  src: string
  alt: string
  presetId?: string
}

export interface TripStopDraft {
  id: string
  name: string
  kind: 'origin' | 'stop' | 'destination'
  arrivalAt?: string
  departureAt?: string
  stayDuration?: string
  notes?: string
}

export interface TripSegmentDraft {
  id: string
  fromStopId: string
  toStopId: string
  mode: TravelMode
}

export interface TripInviteDraft {
  id: string
  email: string
  status: 'pending-invite'
}

export interface CreateTripDraft {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  baseCurrency: string
  description: string
  cover?: TripCover
  stops: TripStopDraft[]
  segments: TripSegmentDraft[]
  invites: TripInviteDraft[]
  skipInvites: boolean
}

export interface CreateTripInput {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  baseCurrency: string
  description?: string
  cover?: TripCover
  stops: TripStop[]
  inviteEmails: string[]
}
