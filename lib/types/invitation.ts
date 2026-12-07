export type TripInvitationStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'

export interface PublicUserProfile {
  uid: string
  handle: string
  tripSplitId: string
  displayName: string
  photoURL: string | null
}

export interface TripInvitation {
  id: string
  tripId: string
  tripName: string
  tripOrigin?: string
  tripDestination?: string
  senderUid: string
  senderName: string
  senderTripSplitId: string
  recipientUid: string
  recipientName: string
  recipientTripSplitId: string
  status: TripInvitationStatus
  createdAt: string
  updatedAt: string
}
