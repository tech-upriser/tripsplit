import { APP_TIME_ZONE, daysBetween, formatClockTime, toDateKey } from '@/lib/dashboard/dates'
import { formatMoney } from '@/lib/format'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import type { ActivityEvent, DateKey } from '@/lib/types/dashboard'

export interface ActivityItemView {
  id: string
  actorName: string
  /** Sentence that follows the actor's name, e.g. "added a dinner expense of ₹1,200". */
  description: string
  tripName: string
  tripHref: string
  occurredAt: string
  timeLabel: string
  kind: ActivityEvent['kind']
}

export interface ActivityDayGroup {
  key: DateKey
  label: string
  items: ActivityItemView[]
}

function firstName(name: string) {
  return name.split(/\s+/)[0] ?? name
}

export function describeActivity(event: ActivityEvent, currentUserId: string): string {
  switch (event.kind) {
    case 'expense-added':
      return `added ${withArticle(event.label)} expense of ${formatMoney(event.amountMinor, event.currency)}`
    case 'member-joined':
      return `joined ${event.tripName}`
    case 'member-left':
      return `left ${event.tripName} early`
    case 'stop-added':
      return `added ${event.stopName} to the itinerary`
    case 'segment-updated':
      return `changed ${event.from} → ${event.to} to travel by ${TRAVEL_MODES[event.mode].label.toLowerCase()}`
    case 'settlement-recorded': {
      const recipient = event.toName === currentUserId ? 'you' : firstName(event.toName)
      return `paid ${recipient} ${formatMoney(event.amountMinor, event.currency)}`
    }
  }
}

function withArticle(label: string) {
  return /^[aeiou]/i.test(label) ? `an ${label}` : `a ${label}`
}

function timeLabel(occurredAt: Date, now: Date) {
  const minutes = Math.floor((now.getTime() - occurredAt.getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 12 * 60) return `${Math.floor(minutes / 60)}h ago`
  return formatClockTime(occurredAt)
}

function dayLabel(key: DateKey, today: DateKey) {
  const diff = daysBetween(key, today)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  const date = new Date(`${key}T12:00:00Z`)
  return new Intl.DateTimeFormat('en-GB', {
    weekday: diff < 7 ? 'long' : undefined,
    day: diff < 7 ? undefined : 'numeric',
    month: diff < 7 ? undefined : 'long',
    timeZone: 'UTC',
  }).format(date)
}

export function toActivityItem(event: ActivityEvent, currentUserId: string, now: Date): ActivityItemView {
  return {
    id: event.id,
    actorName: event.actor.id === currentUserId ? 'You' : firstName(event.actor.name),
    description: describeActivity(event, currentUserId),
    tripName: event.tripName,
    tripHref: `/trips/${encodeURIComponent(event.tripId)}`,
    occurredAt: event.occurredAt,
    timeLabel: timeLabel(new Date(event.occurredAt), now),
    kind: event.kind,
  }
}

/** Newest first, grouped by calendar day in the app's time zone. */
export function groupActivityByDay(
  events: ActivityEvent[],
  currentUserId: string,
  now: Date,
): ActivityDayGroup[] {
  const today = toDateKey(now, APP_TIME_ZONE)
  const sorted = [...events].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
  const groups = new Map<DateKey, ActivityDayGroup>()

  for (const event of sorted) {
    const key = toDateKey(new Date(event.occurredAt), APP_TIME_ZONE)
    let group = groups.get(key)
    if (!group) {
      group = { key, label: dayLabel(key, today), items: [] }
      groups.set(key, group)
    }
    group.items.push(toActivityItem(event, currentUserId, now))
  }
  return [...groups.values()]
}
