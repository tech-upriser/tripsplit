import { addDays, toDateKey } from '@/lib/dashboard/dates'
import type { ActivityEvent, DashboardData, DashboardUser, TripSummary } from '@/lib/types/dashboard'

/**
 * DEMO DATA — preview fixtures for the home dashboard only.
 * Dates are generated relative to "today" so the preview always shows one
 * trip in progress. Replace with the Firestore repository; never write these
 * records anywhere.
 */

const DEMO_USER: DashboardUser = {
  id: 'demo-user-shreya',
  displayName: 'Shreya Kumari',
  firstName: 'Shreya',
  email: 'shreya@example.com',
}

const you = { userId: DEMO_USER.id, name: DEMO_USER.displayName }

function demoTrips(today: string): TripSummary[] {
  const rajasthanStart = addDays(today, -3)
  return [
    {
      id: 'demo-rajasthan-escape',
      name: 'Rajasthan Escape',
      destination: 'Rajasthan',
      startDate: rajasthanStart,
      endDate: addDays(today, 2),
      route: ['Delhi', 'Jaipur', 'Pushkar', 'Udaipur'],
      cover: { src: '/images/udaipur-lake.png', alt: 'Lake Pichola and the City Palace in Udaipur at dusk' },
      itineraryStatus: 'confirmed',
      members: [
        you,
        { userId: 'demo-aman', name: 'Aman Verma' },
        { userId: 'demo-riya', name: 'Riya Sen' },
        { userId: 'demo-karan', name: 'Karan Mehta' },
        { userId: 'demo-neha', name: 'Neha Iyer', joinedOn: today },
      ],
    },
    {
      id: 'demo-goa-long-weekend',
      name: 'Goa Long Weekend',
      destination: 'South Goa',
      startDate: addDays(today, 19),
      endDate: addDays(today, 22),
      route: ['Mumbai', 'Panjim', 'Anjuna', 'Palolem'],
      cover: { src: '/images/trips/goa-palolem.png', alt: 'Palm-lined Palolem beach with fishing boats at golden hour' },
      itineraryStatus: 'confirmed',
      members: [
        you,
        { userId: 'demo-riya', name: 'Riya Sen' },
        { userId: 'demo-ishaan', name: 'Ishaan Rao' },
        { userId: 'demo-tara', name: 'Tara Dsouza' },
      ],
    },
    {
      id: 'demo-spiti-circuit',
      name: 'Spiti Valley Circuit',
      destination: 'Himachal Pradesh',
      startDate: addDays(today, 96),
      endDate: addDays(today, 105),
      route: ['Shimla', 'Kalpa', 'Kaza', 'Chandratal', 'Manali'],
      cover: { src: '/images/trips/spiti-valley.png', alt: 'Key Monastery on a ridge above the Spiti river valley' },
      itineraryStatus: 'draft',
      members: [
        you,
        { userId: 'demo-aman', name: 'Aman Verma' },
        { userId: 'demo-karan', name: 'Karan Mehta' },
      ],
    },
    {
      id: 'demo-kerala-backwaters',
      name: 'Kerala Backwaters',
      destination: 'Kerala',
      startDate: addDays(today, -62),
      endDate: addDays(today, -56),
      route: ['Kochi', 'Munnar', 'Alleppey', 'Varkala'],
      cover: { src: '/images/trips/kerala-backwaters.png', alt: 'A houseboat gliding along a palm-lined Kerala canal' },
      itineraryStatus: 'confirmed',
      members: [
        you,
        { userId: 'demo-neha', name: 'Neha Iyer' },
        { userId: 'demo-riya', name: 'Riya Sen' },
        { userId: 'demo-dev', name: 'Dev Malhotra' },
        { userId: 'demo-kabir', name: 'Kabir Shah', leftOn: addDays(today, -59) },
      ],
    },
    {
      id: 'demo-meghalaya-monsoon',
      name: 'Meghalaya Monsoon',
      destination: 'Meghalaya',
      startDate: addDays(today, -240),
      endDate: addDays(today, -235),
      route: ['Guwahati', 'Shillong', 'Cherrapunji', 'Dawki'],
      cover: { src: '/images/trips/meghalaya-cherrapunji.png', alt: 'A waterfall plunging into a misty green gorge in Meghalaya' },
      itineraryStatus: 'confirmed',
      members: [
        you,
        { userId: 'demo-aman', name: 'Aman Verma' },
        { userId: 'demo-ishaan', name: 'Ishaan Rao' },
      ],
    },
  ]
}

function demoActivity(now: Date): ActivityEvent[] {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
  const rajasthan = { tripId: 'demo-rajasthan-escape', tripName: 'Rajasthan Escape' }
  const goa = { tripId: 'demo-goa-long-weekend', tripName: 'Goa Long Weekend' }
  const spiti = { tripId: 'demo-spiti-circuit', tripName: 'Spiti Valley Circuit' }

  return [
    { id: 'a1', ...rajasthan, actor: { id: 'demo-riya', name: 'Riya Sen' }, occurredAt: ago(24), kind: 'expense-added', label: 'dinner', amountMinor: 120_000, currency: 'INR' },
    { id: 'a2', ...rajasthan, actor: { id: 'demo-neha', name: 'Neha Iyer' }, occurredAt: ago(185), kind: 'member-joined' },
    { id: 'a3', ...rajasthan, actor: { id: 'demo-aman', name: 'Aman Verma' }, occurredAt: ago(320), kind: 'stop-added', stopName: 'Ajmer' },
    { id: 'a4', ...rajasthan, actor: { id: 'demo-karan', name: 'Karan Mehta' }, occurredAt: ago(60 * 26), kind: 'segment-updated', from: 'Pushkar', to: 'Udaipur', mode: 'bus' },
    { id: 'a5', ...goa, actor: { id: 'demo-tara', name: 'Tara Dsouza' }, occurredAt: ago(60 * 30), kind: 'member-joined' },
    { id: 'a6', ...rajasthan, actor: { id: 'demo-aman', name: 'Aman Verma' }, occurredAt: ago(60 * 50), kind: 'expense-added', label: 'haveli stay', amountMinor: 1_840_000, currency: 'INR' },
    { id: 'a7', ...goa, actor: { id: 'demo-riya', name: 'Riya Sen' }, occurredAt: ago(60 * 74), kind: 'expense-added', label: 'villa deposit', amountMinor: 720_000, currency: 'INR' },
    { id: 'a8', ...spiti, actor: { id: 'demo-karan', name: 'Karan Mehta' }, occurredAt: ago(60 * 99), kind: 'stop-added', stopName: 'Chandratal Lake' },
  ]
}

export function buildDemoDashboard(now: Date): DashboardData {
  const today = toDateKey(now)
  return {
    source: 'demo',
    user: DEMO_USER,
    trips: demoTrips(today),
    activity: demoActivity(now),
    balances: [
      { tripId: 'demo-rajasthan-escape', tripName: 'Rajasthan Escape', currency: 'INR', netMinor: 245_000 },
      { tripId: 'demo-goa-long-weekend', tripName: 'Goa Long Weekend', currency: 'INR', netMinor: -180_000 },
      { tripId: 'demo-kerala-backwaters', tripName: 'Kerala Backwaters', currency: 'INR', netMinor: 0 },
    ],
    notificationsReadAt: new Date(now.getTime() - 6 * 60 * 60_000).toISOString(),
  }
}

/** A signed-up traveller who hasn't created or joined a trip yet. */
export function buildDemoFirstTimeDashboard(): DashboardData {
  return { source: 'demo', user: DEMO_USER, trips: [], activity: [], balances: [] }
}
