import type {
  CreateTripDraft,
  CreateTripInput,
  TravelMode,
  TripCoverPreset,
  TripSegmentDraft,
  TripStop,
  TripStopDraft,
} from '@/lib/types/trip'

export const COVER_PRESETS: TripCoverPreset[] = [
  {
    id: 'udaipur',
    label: 'Udaipur Dusk',
    src: '/images/udaipur-lake.png',
    alt: 'Lake Pichola and the City Palace in Udaipur at dusk',
  },
  {
    id: 'goa',
    label: 'Palolem Coast',
    src: '/images/trips/goa-palolem.png',
    alt: 'Palm-lined Palolem beach with fishing boats at golden hour',
  },
  {
    id: 'spiti',
    label: 'Spiti Ridge',
    src: '/images/trips/spiti-valley.png',
    alt: 'Key Monastery on a ridge above the Spiti river valley',
  },
  {
    id: 'kerala',
    label: 'Kerala Canals',
    src: '/images/trips/kerala-backwaters.png',
    alt: 'A houseboat gliding along a palm-lined Kerala canal',
  },
  {
    id: 'meghalaya',
    label: 'Meghalaya Falls',
    src: '/images/trips/meghalaya-cherrapunji.png',
    alt: 'A waterfall plunging into a misty green gorge in Meghalaya',
  },
]

let draftCounter = 0
export function nextDraftId(prefix: string) {
  draftCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${draftCounter}`
}

export function createInitialTripDraft(): CreateTripDraft {
  const originId = 'stop-origin'
  const destinationId = 'stop-destination'
  return {
    name: '',
    origin: '',
    destination: '',
    startDate: '',
    endDate: '',
    baseCurrency: 'INR',
    description: '',
    cover: COVER_PRESETS[0],
    stops: [
      { id: originId, name: '', kind: 'origin' },
      { id: destinationId, name: '', kind: 'destination' },
    ],
    segments: [
      {
        id: 'seg-initial',
        fromStopId: originId,
        toStopId: destinationId,
        mode: 'car',
      },
    ],
    invites: [],
    skipInvites: false,
  }
}

/**
 * Rebuilds consecutive travel segments whenever stops are added, removed, or reordered,
 * preserving the chosen transport mode for any consecutive stop pair that stayed adjacent.
 */
export function rebuildSegments(
  stops: TripStopDraft[],
  previousSegments: TripSegmentDraft[],
  fallbackMode: TravelMode = 'car',
): TripSegmentDraft[] {
  const modeByPair = new Map<string, TravelMode>()
  for (const seg of previousSegments) {
    modeByPair.set(`${seg.fromStopId}->${seg.toStopId}`, seg.mode)
  }

  const next: TripSegmentDraft[] = []
  for (let i = 0; i < stops.length - 1; i += 1) {
    const fromStopId = stops[i].id
    const toStopId = stops[i + 1].id
    const preserved = modeByPair.get(`${fromStopId}->${toStopId}`)
    next.push({
      id: `seg-${fromStopId}-${toStopId}`,
      fromStopId,
      toStopId,
      mode: preserved ?? fallbackMode,
    })
  }
  return next
}

/** Keeps the first and last stop names aligned with Step 1 origin and destination. */
export function syncRouteEndpoints(
  stops: TripStopDraft[],
  origin: string,
  destination: string,
): TripStopDraft[] {
  return stops.map((stop, index) => {
    if (index === 0) return { ...stop, name: origin, kind: 'origin' }
    if (index === stops.length - 1) return { ...stop, name: destination, kind: 'destination' }
    return stop
  })
}

export function insertStopAfter(
  stops: TripStopDraft[],
  segments: TripSegmentDraft[],
  afterIndex: number,
  name = '',
): { stops: TripStopDraft[]; segments: TripSegmentDraft[]; newStopId: string } {
  const safeIndex = Math.max(0, Math.min(afterIndex, stops.length - 2))
  const newStop: TripStopDraft = {
    id: nextDraftId('stop'),
    name,
    kind: 'stop',
  }

  const existingMode = segments[safeIndex]?.mode ?? 'car'
  const nextStops = [
    ...stops.slice(0, safeIndex + 1),
    newStop,
    ...stops.slice(safeIndex + 1),
  ]

  const modeByPair = new Map<string, TravelMode>()
  for (const seg of segments) {
    modeByPair.set(`${seg.fromStopId}->${seg.toStopId}`, seg.mode)
  }
  // Preserve the existing leg mode on the first half of the split.
  modeByPair.set(`${stops[safeIndex].id}->${newStop.id}`, existingMode)

  const nextSegments = nextStops.slice(0, -1).map((stop, i) => {
    const to = nextStops[i + 1]
    return {
      id: `seg-${stop.id}-${to.id}`,
      fromStopId: stop.id,
      toStopId: to.id,
      mode: modeByPair.get(`${stop.id}->${to.id}`) ?? existingMode,
    }
  })

  return { stops: nextStops, segments: nextSegments, newStopId: newStop.id }
}

export function removeStopAt(
  stops: TripStopDraft[],
  segments: TripSegmentDraft[],
  index: number,
): { stops: TripStopDraft[]; segments: TripSegmentDraft[] } {
  if (index <= 0 || index >= stops.length - 1) return { stops, segments }
  const fallback = segments[index - 1]?.mode ?? 'car'
  const nextStops = stops.filter((_, i) => i !== index)
  return {
    stops: nextStops,
    segments: rebuildSegments(nextStops, segments, fallback),
  }
}

export function moveIntermediateStop(
  stops: TripStopDraft[],
  segments: TripSegmentDraft[],
  fromIndex: number,
  toIndex: number,
): { stops: TripStopDraft[]; segments: TripSegmentDraft[] } {
  if (
    fromIndex <= 0 ||
    fromIndex >= stops.length - 1 ||
    toIndex <= 0 ||
    toIndex >= stops.length - 1 ||
    fromIndex === toIndex
  ) {
    return { stops, segments }
  }
  const nextStops = [...stops]
  const [moved] = nextStops.splice(fromIndex, 1)
  nextStops.splice(toIndex, 0, moved)
  return {
    stops: nextStops,
    segments: rebuildSegments(nextStops, segments, 'car'),
  }
}

export function toCreateTripInput(draft: CreateTripDraft): CreateTripInput {
  const stops: TripStop[] = draft.stops.map((stop, index) => {
    const outgoing = draft.segments[index]
    const notesParts = [
      stop.stayDuration ? `Stay: ${stop.stayDuration.trim()}` : '',
      stop.notes?.trim() ?? '',
    ].filter(Boolean)

    return {
      id: stop.id,
      name: stop.name.trim(),
      order: (index + 1) * 100,
      arrivalAt: stop.arrivalAt || undefined,
      departureAt: stop.departureAt || undefined,
      notes: notesParts.length > 0 ? notesParts.join(' · ') : undefined,
      modeToNext: outgoing?.mode,
    }
  })

  return {
    name: draft.name.trim(),
    origin: draft.origin.trim(),
    destination: draft.destination.trim(),
    startDate: draft.startDate,
    endDate: draft.endDate,
    baseCurrency: draft.baseCurrency,
    description: draft.description.trim() || undefined,
    cover: draft.cover,
    stops,
    inviteEmails: draft.skipInvites ? [] : draft.invites.map((inv) => inv.email.trim().toLowerCase()),
  }
}
