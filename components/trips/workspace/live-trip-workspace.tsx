'use client'

import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChartPie,
  Check,
  Coins,
  Copy,
  Info,
  LayoutDashboard,
  LoaderCircle,
  Map,
  MapPin,
  MessageCircle,
  Scale,
  Users,
  Wallet,
} from 'lucide-react'
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { toast } from 'sonner'

import { NotificationsMenu } from '@/components/app-shell/notifications-menu'
import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { Logo } from '@/components/brand/logo'
const BalancesTab = lazy(() => import('@/components/trips/workspace/balances-tab').then((module) => ({ default: module.BalancesTab })))
const ExpensesTab = lazy(() => import('@/components/trips/workspace/expenses-tab').then((module) => ({ default: module.ExpensesTab })))
const PeopleTab = lazy(() => import('@/components/trips/workspace/people-tab').then((module) => ({ default: module.PeopleTab })))
const ReportTab = lazy(() => import('@/components/trips/workspace/report-tab').then((module) => ({ default: module.ReportTab })))
const ItineraryTab = lazy(() => import('@/components/trips/workspace/itinerary-tab').then((module) => ({ default: module.ItineraryTab })))
import { TripDetailsDialog } from '@/components/trips/workspace/trip-details-dialog'
import type { TripWorkspaceTab } from '@/components/trips/workspace/trip-workspace-shell'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  deleteTripExpense,
  recordTripSettlement,
  saveTripExpense,
  subscribeToTripExpenses,
  subscribeToTripSettlements,
  voidTripSettlement,
} from '@/lib/data/expense-repository'
import { subscribeToTripInvitations } from '@/lib/data/invitation-service'
import { leaveTrip } from '@/lib/data/member-service'
import { tripService } from '@/lib/data/trip-service'
import { getFirestoreDb } from '@/lib/firebase/client'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import { formatMinorAmount } from '@/lib/trips/expenses'
import { buildTripReport } from '@/lib/trips/report'
import { buildTripInviteLink, buildWhatsAppShareUrl } from '@/lib/trips/whatsapp'
import type { TripExpense } from '@/lib/types/expense'
import type { TripInvitation } from '@/lib/types/invitation'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'
import type { CreateTripInput, TripWorkspaceMember } from '@/lib/types/trip'
import { cn } from '@/lib/utils'

interface LiveTripStop {
  id: string
  name: string
  order: number
  arrivalAt?: string
  departureAt?: string
  stayDuration?: string
  notes?: string
  modeToNext?: keyof typeof TRAVEL_MODES
}

interface LiveTripRecord {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  baseCurrency: string
  description: string
  cover?: { src: string; alt: string }
  createdByName: string
  status: 'active' | 'closed'
  inviteCode: string
  memberCount: number
  planVersion: number
  updatedAt: string
}

const WORKSPACE_TABS: {
  id: TripWorkspaceTab
  label: string
  icon: typeof LayoutDashboard
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'itinerary', label: 'Itinerary', icon: Map },
  { id: 'expenses', label: 'Expenses', icon: Wallet },
  { id: 'balances', label: 'Balances', icon: Scale },
  { id: 'report', label: 'Report', icon: ChartPie },
  { id: 'people', label: 'People', icon: Users },
]

function isWorkspaceTab(value?: string): value is TripWorkspaceTab {
  return Boolean(value && WORKSPACE_TABS.some((tab) => tab.id === value))
}

function asIsoDateTime(value: unknown): string | undefined {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return value
  return undefined
}

function dateLabel(value: string) {
  if (!value) return 'Date not set'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function timestampLabel(value?: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function LiveTripWorkspace({
  tripId,
  initialTab = 'overview',
}: {
  tripId: string
  initialTab?: string
}) {
  const router = useRouter()
  const { authUser, authLoading, openAuth } = useAuthDialog()
  const [activeTab, setActiveTab] = useState<TripWorkspaceTab>(
    isWorkspaceTab(initialTab) ? initialTab : 'overview',
  )
  const [trip, setTrip] = useState<LiveTripRecord | null>(null)
  const [stops, setStops] = useState<LiveTripStop[]>([])
  const [members, setMembers] = useState<TripWorkspaceMember[]>([])
  const [expenses, setExpenses] = useState<TripExpense[]>([])
  const [settlements, setSettlements] = useState<TripSettlement[]>([])
  const [pendingInvitations, setPendingInvitations] = useState<TripInvitation[]>([])
  const [currentMember, setCurrentMember] = useState<TripWorkspaceMember | null>(null)
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [subError, setSubError] = useState('')
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [tripMutationBusy, setTripMutationBusy] = useState(false)

  useEffect(() => {
    setActiveTab(isWorkspaceTab(initialTab) ? initialTab : 'overview')
  }, [initialTab])

  useEffect(() => {
    if (authLoading) return
    if (!authUser) {
      setLoading(false)
      setError('Sign in to open this trip workspace.')
      return
    }

    const db = getFirestoreDb()
    if (!db) {
      setLoading(false)
      setError('This trip is temporarily unavailable. Please try again shortly.')
      return
    }

    setLoading(true)
    setError('')
    setSubError('')

    const unsubscribeTrip = onSnapshot(
      doc(db, 'trips', tripId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setTrip(null)
          setError('This trip could not be found, or you do not have access to it.')
          setLoading(false)
          return
        }
        const data = snapshot.data()
        setTrip({
          name: typeof data.name === 'string' ? data.name : 'Untitled trip',
          origin: typeof data.origin === 'string' ? data.origin : '',
          destination: typeof data.destination === 'string' ? data.destination : '',
          startDate: typeof data.startDate === 'string' ? data.startDate : '',
          endDate: typeof data.endDate === 'string' ? data.endDate : '',
          baseCurrency: typeof data.baseCurrency === 'string' ? data.baseCurrency : 'INR',
          description: typeof data.description === 'string' ? data.description : '',
          cover:
            data.cover && typeof data.cover.src === 'string' && typeof data.cover.alt === 'string'
              ? data.cover
              : undefined,
          createdByName: typeof data.createdByName === 'string' ? data.createdByName : 'Trip organiser',
          status: data.status === 'closed' ? 'closed' : 'active',
          inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : '',
          memberCount: typeof data.memberCount === 'number' ? data.memberCount : 1,
          planVersion: typeof data.planVersion === 'number' && Number.isSafeInteger(data.planVersion) ? data.planVersion : 0,
          updatedAt: asIsoDateTime(data.updatedAt) ?? '',
        })
        setError('')
        setLoading(false)
      },
      (snapshotError) => {
        setError(
          snapshotError.code === 'permission-denied'
            ? 'You do not have access to this trip. Ask the trip organiser for an invite code.'
            : 'This trip could not be loaded. Check your connection and try again.',
        )
        setLoading(false)
      },
    )

    const unsubscribeStops = onSnapshot(
      query(collection(db, 'trips', tripId, 'stops'), orderBy('order')),
      (snapshot) => {
        setStops(
          snapshot.docs.map((stopDoc) => {
            const data = stopDoc.data()
            return {
              id: stopDoc.id,
              name: typeof data.name === 'string' ? data.name : 'Unnamed stop',
              order: typeof data.order === 'number' ? data.order : 0,
              arrivalAt: typeof data.arrivalAt === 'string' ? data.arrivalAt : undefined,
              departureAt: typeof data.departureAt === 'string' ? data.departureAt : undefined,
              stayDuration: typeof data.stayDuration === 'string' ? data.stayDuration : undefined,
              notes: typeof data.notes === 'string' ? data.notes : undefined,
              modeToNext:
                typeof data.modeToNext === 'string' && data.modeToNext in TRAVEL_MODES
                  ? (data.modeToNext as keyof typeof TRAVEL_MODES)
                  : undefined,
            }
          }),
        )
      },
      () => {
        setSubError('Some route details could not be loaded right now.')
      },
    )

    const unsubscribeMembers = onSnapshot(
      query(collection(db, 'trips', tripId, 'members'), orderBy('joinedAt', 'asc')),
      (snapshot) => {
        const nextMembers: TripWorkspaceMember[] = snapshot.docs.map((memberDoc) => {
          const data = memberDoc.data()
          const status =
            data.status === 'left'
              ? 'left'
              : data.status === 'pending-invite'
                ? 'pending-invite'
                : 'joined'
          return {
            id: memberDoc.id,
            name: typeof data.name === 'string' ? data.name : 'Traveller',
            tripSplitId: typeof data.tripSplitId === 'string' ? data.tripSplitId : undefined,
            role: data.role === 'admin' ? 'admin' : 'member',
            status,
            joinedAt: asIsoDateTime(data.joinedAt),
            leftAt: asIsoDateTime(data.leftAt),
          }
        })
        setMembers(nextMembers)
      },
      () => {
        setSubError('Some traveller details could not be loaded right now.')
      },
    )

    const unsubscribeCurrentMember = onSnapshot(
      doc(db, 'trips', tripId, 'members', authUser.uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setCurrentMember(null)
          return
        }
        const data = snapshot.data()
        const status =
          data.status === 'left'
            ? 'left'
            : data.status === 'pending-invite'
              ? 'pending-invite'
              : 'joined'
        setCurrentMember({
          id: snapshot.id,
          name: typeof data.name === 'string' ? data.name : authUser.displayName || 'Traveller',
          tripSplitId: typeof data.tripSplitId === 'string' ? data.tripSplitId : undefined,
          role: data.role === 'admin' ? 'admin' : 'member',
          status,
          joinedAt: asIsoDateTime(data.joinedAt),
          leftAt: asIsoDateTime(data.leftAt),
        })
      },
    )

    let unsubscribeExpenses = () => {}
    let unsubscribeSettlements = () => {}
    try {
      unsubscribeExpenses = subscribeToTripExpenses(
        tripId,
        (nextExpenses) => setExpenses(nextExpenses),
        () => setSubError('Shared expenses could not be refreshed. Check your connection.'),
      )
      unsubscribeSettlements = subscribeToTripSettlements(
        tripId,
        (nextSettlements) => setSettlements(nextSettlements),
        () => setSubError('Recorded payments could not be refreshed. Check your connection.'),
      )
    } catch {
      setSubError('Live expense sync is temporarily unavailable.')
    }

    return () => {
      unsubscribeTrip()
      unsubscribeStops()
      unsubscribeMembers()
      unsubscribeCurrentMember()
      unsubscribeExpenses()
      unsubscribeSettlements()
    }
  }, [tripId, authUser, authLoading])

  useEffect(() => {
    if (!authUser || currentMember?.role !== 'admin' || currentMember?.status !== 'joined') {
      setPendingInvitations([])
      return
    }
    return subscribeToTripInvitations(tripId, (next) => setPendingInvitations(next))
  }, [tripId, authUser, currentMember?.role, currentMember?.status])

  useEffect(() => {
    if (!trip || !currentMember || currentMember.role !== 'admin' || currentMember.status !== 'joined' || trip.inviteCode) return

    let cancelled = false
    void tripService.ensureInviteCode(tripId).then((result) => {
      if (!cancelled && !result.ok) setSubError(result.message)
    })

    return () => {
      cancelled = true
    }
  }, [tripId, trip?.inviteCode, currentMember?.role, currentMember?.status])

  const liveTripInput = useMemo<CreateTripInput | null>(() => {
    if (!trip) return null
    return {
      name: trip.name, origin: trip.origin, destination: trip.destination,
      startDate: trip.startDate, endDate: trip.endDate, baseCurrency: trip.baseCurrency,
      description: trip.description, cover: trip.cover,
      stops: stops.map((stop) => ({ ...stop })), inviteEmails: [],
    }
  }, [trip, stops])

  const report = useMemo(() => {
    if (!trip) return null
    return buildTripReport({
      currency: trip.baseCurrency,
      members,
      expenses,
      settlements,
    })
  }, [trip, members, expenses, settlements])

  function changeTab(tab: TripWorkspaceTab) {
    setActiveTab(tab)
    const queryString = tab === 'overview' ? '' : `?tab=${tab}`
    router.push(`/trips/${encodeURIComponent(tripId)}${queryString}`, { scroll: false })
  }

  async function copyInviteCode() {
    if (!trip?.inviteCode) return
    try {
      await navigator.clipboard.writeText(trip.inviteCode)
      setCopied('code')
      toast.success('Invite code copied.')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      toast.error('Could not copy the code. Select and copy it manually.')
    }
  }

  async function copyInviteLink() {
    if (!trip?.inviteCode) return
    const link = `${window.location.origin}/home?join=${encodeURIComponent(trip.inviteCode)}`
    try {
      await navigator.clipboard.writeText(link)
      setCopied('link')
      toast.success('Invite link copied.')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      toast.error('Could not copy the link. Share the six-character code instead.')
    }
  }

  function currentTripVersion() {
    return trip ? String(trip.planVersion) : ''
  }

  async function runTripMutation(
    action: () => Promise<{ ok: true } | { ok: false; message: string }>,
    successMessage: string,
  ) {
    if (tripMutationBusy) return
    setTripMutationBusy(true)
    try {
      const result = await action()
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success(successMessage)
    } catch (mutationError) {
      toast.error(mutationError instanceof Error ? mutationError.message : 'This change could not be saved.')
    } finally {
      setTripMutationBusy(false)
    }
  }

  async function handleSaveLiveTrip(input: CreateTripInput, expectedVersion: string) {
    setTripMutationBusy(true)
    try {
      const result = await tripService.updateTripDetails(tripId, input, expectedVersion)
      if (!result.ok) throw new Error(result.message)
      toast.success('Trip details saved.')
    } finally {
      setTripMutationBusy(false)
    }
  }

  async function handleSaveLiveItinerary(nextTrip: CreateTripInput, expectedVersion: string) {
    setTripMutationBusy(true)
    try {
      const result = await tripService.saveItinerary(tripId, nextTrip.stops, expectedVersion)
      if (!result.ok) throw new Error(result.message)
      toast.success('Itinerary updated.')
    } finally {
      setTripMutationBusy(false)
    }
  }

  async function handleSetLiveTripClosed(closed: boolean) {
    await runTripMutation(
      () => tripService.setTripClosed(tripId, closed),
      closed ? 'Trip closed. Historical data remains available.' : 'Trip reopened.',
    )
  }

  async function handleSaveExpense(expense: TripExpense, expectedUpdatedAt?: string) {
    await saveTripExpense(tripId, expense, expectedUpdatedAt)
    toast.success('Expense saved.')
  }

  async function handleDeleteExpense(expenseId: string) {
    await deleteTripExpense(tripId, expenseId)
    toast.success('Expense removed.')
  }

  async function handleRecordSettlement(transfer: SuggestedTransfer): Promise<string | null> {
    try {
      await recordTripSettlement(tripId, transfer)
      toast.success('Payment recorded.')
      return null
    } catch (recordError) {
      return recordError instanceof Error ? recordError.message : 'This payment could not be recorded.'
    }
  }

  async function handleVoidSettlement(settlementId: string): Promise<string | null> {
    try {
      await voidTripSettlement(tripId, settlementId)
      toast.success('Payment undone.')
      return null
    } catch (voidError) {
      return voidError instanceof Error ? voidError.message : 'This payment could not be undone.'
    }
  }

  async function handleLeaveTrip() {
    if (leaving) return
    setLeaving(true)
    try {
      const result = await leaveTrip(tripId)
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      setLeaveDialogOpen(false)
      toast.success('You have left this trip. Historical expenses and balances remain available to view.')
    } finally {
      setLeaving(false)
    }
  }

  if (loading || authLoading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-5">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Opening your trip journal…
        </div>
      </main>
    )
  }

  if (!authUser) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center">
        <p className="eyebrow text-coral-ink">Private trip</p>
        <h1 className="font-serif text-3xl font-semibold text-primary">Sign in to open this trip</h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          Trips are private to invited travellers. Sign in with your TripSplit account to view expenses, balances and the route.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button size="touch" onClick={() => openAuth('login')}>Sign in</Button>
          <Link href="/home" className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-primary hover:bg-muted">
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to home
          </Link>
        </div>
      </main>
    )
  }

  if (!trip || !report) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center">
        <p role="alert" className="max-w-md text-sm text-destructive">{error || 'This trip is not available.'}</p>
        <Link href="/trips" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-muted">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to your journeys
        </Link>
      </main>
    )
  }

  const cover = trip.cover ?? { src: '/images/udaipur-lake.png', alt: `${trip.destination} travel cover` }
  const activeMembers = members.filter((person) => person.status === 'joined')
  const formerMembers = members.filter((person) => person.status === 'left')
  const isAdmin = currentMember?.role === 'admin' && currentMember?.status === 'joined'
  const isFormerMember = currentMember?.status === 'left'
  const isActiveMember = currentMember?.status === 'joined'
  const readOnly = trip.status === 'closed' || !isActiveMember
  const readOnlyReason =
    trip.status === 'closed'
      ? 'Trip closed · read only'
      : isFormerMember
        ? 'Former member · view only'
        : 'Read only'

  return (
    <div className="min-h-dvh bg-background pb-12">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-8">
          <Link href="/home" aria-label="TripSplit home"><Logo /></Link>
          <div className="flex items-center gap-2">
            <NotificationsMenu items={[]} />
            <Link
              href="/trips"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              All journeys
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-6 md:px-8 md:pt-9">
        <Link href="/trips" className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to your journeys
        </Link>

        {isActiveMember && trip.status === 'active' && liveTripInput && (
          <div className="flex justify-end">
            <TripDetailsDialog trip={liveTripInput} version={currentTripVersion()} onSave={handleSaveLiveTrip} currencyLocked={true} saving={tripMutationBusy} />
          </div>
        )}
        <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
          <div className="relative h-64 sm:h-[22rem]">
            <Image src={cover.src} alt={cover.alt} fill priority sizes="(min-width: 1024px) 1100px, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-forest/95 via-forest/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
              <p className="mb-2 w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                {trip.status === 'closed' ? 'Completed trip' : isFormerMember ? 'Former traveller · Historical view' : 'Active trip'}
              </p>
              <h1 className="font-serif text-3xl font-semibold text-white sm:text-5xl">{trip.name}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/90 sm:text-base">
                <MapPin className="size-4 shrink-0" aria-hidden="true" />
                <span>{trip.origin}</span>
                <span aria-hidden="true">→</span>
                <span>{trip.destination}</span>
              </p>
            </div>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Travel dates</p>
                <p className="truncate text-sm font-medium">{dateLabel(trip.startDate)} – {dateLabel(trip.endDate)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                <Coins className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Base currency</p>
                <p className="text-sm font-medium">{trip.baseCurrency}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                <Users className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Travellers</p>
                <p className="text-sm font-medium">
                  {activeMembers.length || trip.memberCount} active
                  {formerMembers.length > 0 ? ` · ${formerMembers.length} former` : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        <nav aria-label="Trip workspace sections" className="w-full md:mx-0">
          <div className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-soft sm:flex sm:flex-wrap">
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon
              const selected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`workspace-tab-${tab.id}`}
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => changeTab(tab.id)}
                  className={[
                    'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:w-auto sm:px-4',
                    selected
                      ? 'bg-primary text-primary-foreground shadow-soft'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  ].join(' ')}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {tab.label}
                </button>
              )
            })}
          </div>
        </nav>

        {isFormerMember && (
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/45 px-4 py-3 text-sm text-secondary-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              You left this trip{currentMember?.leftAt ? ` on ${timestampLabel(currentMember.leftAt)}` : ''}. You can still view historical expenses, balances and the route, but adding or editing records is disabled.
            </p>
          </div>
        )}

        {subError && (
          <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
            {subError}
          </p>
        )}

        {activeTab === 'overview' && (
          <div className="flex flex-col gap-6">
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Total spent</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-primary">
                  {formatMinorAmount(report.summary.totalSpentMinor, trip.baseCurrency)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Expenses</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-primary">{report.summary.includedExpenseCount}</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Payments left</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-primary">{report.plan.length}</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Route stops</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-primary">{stops.length}</p>
              </div>
            </section>

            {trip.description && (
              <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
                <p className="eyebrow text-coral-ink">Trip notes</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{trip.description}</p>
              </section>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow text-coral-ink">Expenses &amp; balances</p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Where things stand</h2>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => changeTab('expenses')}>
                    Open expenses <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Button>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {report.summary.includedExpenseCount === 0
                    ? 'No expenses recorded yet. Add your first shared cost to start tracking balances.'
                    : report.plan.length > 0
                      ? `${report.plan.length} ${report.plan.length === 1 ? 'transfer settles' : 'transfers settle'} the group right now.`
                      : report.summary.reconciled
                        ? 'Everyone is settled up across all recorded expenses.'
                        : 'Some ledger entries need attention before settlements can be calculated.'}
                </p>
                <Button className="mt-5" variant="outline" onClick={() => changeTab('balances')}>
                  View balances &amp; settle up <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </section>

              {trip.inviteCode && isActiveMember && trip.status === 'active' && (
                <section className="rounded-[1.75rem] border border-primary/15 bg-secondary/45 p-5 shadow-soft sm:p-7">
                  <p className="eyebrow text-coral-ink">Bring your people along</p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Invite travellers</h2>
                  <p className="mt-1 text-sm leading-relaxed text-secondary-foreground">
                    Invite friends on TripSplit by their @TripSplitID, or share this WhatsApp link with new travellers.
                  </p>
                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="flex min-h-12 flex-1 items-center justify-center rounded-xl border border-primary/15 bg-card px-4">
                      <span className="font-mono text-xl font-bold tracking-[0.3em] text-primary">{trip.inviteCode}</span>
                    </div>
                    <Button type="button" variant="outline" onClick={copyInviteCode}>
                      {copied === 'code' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                      {copied === 'code' ? 'Copied' : 'Copy code'}
                    </Button>
                    <Button type="button" variant="outline" onClick={copyInviteLink}>
                      {copied === 'link' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                      {copied === 'link' ? 'Copied' : 'Copy link'}
                    </Button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {typeof window !== 'undefined' && (
                      <a
                        href={buildWhatsAppShareUrl(trip.name, buildTripInviteLink(window.location.origin, trip.inviteCode))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(buttonVariants({ size: 'sm' }))}
                      >
                        <MessageCircle data-icon="inline-start" aria-hidden="true" />
                        Share on WhatsApp
                      </a>
                    )}
                    {isAdmin && (
                      <Button type="button" size="sm" variant="outline" onClick={() => changeTab('people')}>
                        Find by @TripSplitID <ArrowRight data-icon="inline-end" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {activeTab === 'itinerary' && (
          <Suspense fallback={<div className="min-h-40 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role="status">Loading itinerary…</div>}>
            <ItineraryTab
                        trip={liveTripInput}
                        version={currentTripVersion()}
                        onSaveTrip={handleSaveLiveItinerary}
                        readOnly={readOnly || trip.status === 'closed'}
                        canEdit={isActiveMember}
                        saving={tripMutationBusy}
                      />
          </Suspense>
        )}

        {activeTab === 'expenses' && (
          <Suspense fallback={<div className="min-h-40 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role="status">Loading expenses…</div>}>
            <ExpensesTab
                        expenses={expenses}
                        members={members}
                        currency={trip.baseCurrency}
                        readOnly={readOnly}
                        readOnlyReason={readOnlyReason}
                        currentUserId={authUser.uid}
                        isAdmin={isAdmin}
                        enforceMembershipEligibility
                        onSaveExpense={handleSaveExpense}
                        onDeleteExpense={handleDeleteExpense}
                      />
          </Suspense>
        )}

        {activeTab === 'balances' && (
          <Suspense fallback={<div className="min-h-40 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role="status">Loading balances…</div>}>
            <BalancesTab
                        report={report}
                        members={members}
                        settlements={settlements}
                        readOnly={readOnly}
                        readOnlyReason={readOnlyReason}
                        currentUserId={authUser.uid}
                        isAdmin={isAdmin}
                        onRecord={handleRecordSettlement}
                        onVoid={handleVoidSettlement}
                        onSelectTab={changeTab}
                      />
          </Suspense>
        )}

        {activeTab === 'report' && (
          <Suspense fallback={<div className="min-h-40 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role="status">Loading report…</div>}>
            <ReportTab
                        report={report}
                        members={members}
                        closed={trip.status === 'closed'}
                        onSetClosed={isAdmin ? handleSetLiveTripClosed : undefined}
                        onSelectTab={changeTab}
                      />
          </Suspense>
        )}

        {activeTab === 'people' && (
          <Suspense fallback={<div className="min-h-40 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role="status">Loading travellers…</div>}>
            <PeopleTab
                        members={members}
                        tripId={tripId}
                        tripName={trip.name}
                        inviteCode={trip.inviteCode}
                        currentUserId={authUser.uid}
                        isAdmin={isAdmin}
                        isActiveMember={isActiveMember}
                        isFormerMember={isFormerMember}
                        tripStatus={trip.status}
                        pendingInvitations={pendingInvitations}
                        onRequestLeaveTrip={() => setLeaveDialogOpen(true)}
                      />
          </Suspense>
        )}
      </main>

      <Dialog open={leaveDialogOpen} onOpenChange={(open) => { if (!leaving) setLeaveDialogOpen(open) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Leave {trip.name}?</DialogTitle>
            <DialogDescription>
              You will keep read-only access to the trip’s past expenses and balances, and you won’t be included in new expenses added after you leave.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={leaving} onClick={() => setLeaveDialogOpen(false)}>
              Stay in trip
            </Button>
            <Button type="button" variant="destructive" disabled={leaving} onClick={handleLeaveTrip}>
              {leaving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              {leaving ? 'Leaving…' : 'Leave trip'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
