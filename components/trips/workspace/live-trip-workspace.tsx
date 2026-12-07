'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Check, Coins, Copy, LoaderCircle, LogOut, MapPin, Users } from 'lucide-react'
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore'

import { Logo } from '@/components/brand/logo'
import { ExpensesTab } from '@/components/trips/workspace/expenses-tab'
import { BalancesTab } from '@/components/trips/workspace/balances-tab'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { getFirestoreDb } from '@/lib/firebase/client'
import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { tripService } from '@/lib/data/trip-service'
import { leaveTrip } from '@/lib/data/member-service'
import { deleteTripExpense, recordTripSettlement, saveTripExpense, subscribeToTripExpenses, subscribeToTripSettlements, voidTripSettlement } from '@/lib/data/expense-repository'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import { buildTripReport } from '@/lib/trips/report'
import type { TripExpense } from '@/lib/types/expense'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'
import type { TripWorkspaceMember } from '@/lib/types/trip'
import type { TripWorkspaceTab } from '@/components/trips/workspace/trip-workspace-shell'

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
}

interface LiveTripMember {
  id: string
  name: string
  email: string
  role: string
  status: 'joined' | 'left'
  joinedAt?: string
  leftAt?: string
}


function dateLabel(value: string) {
  if (!value) return 'Date not set'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function LiveTripWorkspace({ tripId }: { tripId: string }) {
  const { authUser, authLoading } = useAuthDialog()
  const router = useRouter()
  const [trip, setTrip] = useState<LiveTripRecord | null>(null)
  const [stops, setStops] = useState<LiveTripStop[]>([])
  const [member, setMember] = useState<{ name: string; role: string; status: 'joined' | 'left' } | null>(null)
  const [members, setMembers] = useState<LiveTripMember[]>([])
  const [expenses, setExpenses] = useState<TripExpense[]>([])
  const [settlements, setSettlements] = useState<TripSettlement[]>([])
  const [expensesReady, setExpensesReady] = useState(false)
  const [settlementsReady, setSettlementsReady] = useState(false)
  const ledgerLoading = !expensesReady || !settlementsReady
  const [ledgerError, setLedgerError] = useState('')
  const [activeTab, setActiveTab] = useState<TripWorkspaceTab>('overview')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!authUser) {
      setLoading(false)
      setError('Sign in to view this trip.')
      return
    }

    const db = getFirestoreDb()
    if (!db) {
      setLoading(false)
      setError('Firebase is not configured in this browser.')
      return
    }

    const stopQuery = query(collection(db, 'trips', tripId, 'stops'), orderBy('order'))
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
        })
        setError('')
        setLoading(false)
      },
      (snapshotError) => {
        console.error('Could not load TripSplit trip.', snapshotError)
        setError(
          snapshotError.code === 'permission-denied'
            ? 'You are not a member of this trip, or Firestore rules need to be deployed.'
            : 'This trip could not be loaded. Check your connection and try again.',
        )
        setLoading(false)
      },
    )
    const unsubscribeStops = onSnapshot(
      stopQuery,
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
      (snapshotError) => {
        console.error('Could not load TripSplit route stops.', snapshotError)
        setError('Your trip was found, but its route could not be loaded.')
      },
    )
    const membersQuery = query(collection(db, 'trips', tripId, 'members'), orderBy('joinedAt', 'asc'))
    const unsubscribeMembers = onSnapshot(
      membersQuery,
      (snapshot) => {
        setMembers(snapshot.docs.map((memberDoc) => {
          const data = memberDoc.data()
          const joinedAt = data.joinedAt && typeof data.joinedAt.toDate === 'function'
            ? data.joinedAt.toDate().toISOString()
            : undefined
          const leftAt = data.leftAt && typeof data.leftAt.toDate === 'function'
            ? data.leftAt.toDate().toISOString()
            : undefined
          return {
            id: memberDoc.id,
            name: typeof data.name === 'string' ? data.name : 'Traveller',
            email: typeof data.email === 'string' ? data.email : '',
            role: typeof data.role === 'string' ? data.role : 'member',
            status: data.status === 'left' ? 'left' as const : 'joined' as const,
            joinedAt,
            leftAt,
          }
        }))
      },
      (snapshotError) => {
        console.error('Could not load TripSplit members.', snapshotError)
        setError('Your trip was found, but its traveller list could not be loaded.')
      },
    )
    const unsubscribeMember = onSnapshot(
      doc(db, 'trips', tripId, 'members', authUser.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data()
          setMember({
            name: typeof data.name === 'string' ? data.name : authUser.displayName || 'Traveller',
            role: typeof data.role === 'string' ? data.role : 'member',
            status: data.status === 'left' ? 'left' : 'joined',
          })
        }
      },
    )
    const unsubscribeExpenses = subscribeToTripExpenses(
      tripId,
      (nextExpenses) => {
        setExpenses(nextExpenses)
        setExpensesReady(true)
        setLedgerError('')
      },
      (snapshotError) => {
        console.error('Could not load TripSplit expenses.', snapshotError)
        setLedgerError('Shared expenses could not be loaded. Check your Firestore rules and try again.')
        setExpensesReady(true)
      },
    )
    const unsubscribeSettlements = subscribeToTripSettlements(
      tripId,
      (nextSettlements) => {
        setSettlements(nextSettlements)
        setSettlementsReady(true)
        setLedgerError('')
      },
      (snapshotError) => {
        console.error('Could not load TripSplit settlements.', snapshotError)
        setLedgerError('Payment history could not be loaded. Check your Firestore rules and try again.')
        setSettlementsReady(true)
      },
    )


    return () => {
      unsubscribeTrip()
      unsubscribeStops()
      unsubscribeMember()
      unsubscribeMembers()
      unsubscribeExpenses()
      unsubscribeSettlements()
    }
  }, [tripId, authUser, authLoading])


  const workspaceMembers = useMemo<TripWorkspaceMember[]>(
    () => members.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      role: person.role === 'admin' ? 'admin' : 'member',
      status: person.status,
      joinedAt: person.joinedAt,
      leftAt: person.leftAt,
    })),
    [members],
  )
  const report = useMemo(
    () => buildTripReport({
      currency: trip?.baseCurrency ?? 'INR',
      members: workspaceMembers.map((person) => ({ id: person.id })),
      expenses,
      settlements,
    }),
    [trip?.baseCurrency, workspaceMembers, expenses, settlements],
  )
  const activeMember = member?.status === 'joined' && trip?.status === 'active'
  const isTripAdmin = member?.status === 'joined' && member.role === 'admin'

  async function handleSaveExpense(expense: TripExpense) {
    await saveTripExpense(tripId, expense)
  }

  async function handleDeleteExpense(expenseId: string) {
    await deleteTripExpense(tripId, expenseId)
  }

  async function handleRecordSettlement(transfer: SuggestedTransfer): Promise<string | null> {
    try {
      await recordTripSettlement(tripId, transfer)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'This payment could not be recorded.'
    }
  }

  async function handleVoidSettlement(settlementId: string): Promise<string | null> {
    try {
      await voidTripSettlement(tripId, settlementId)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'This payment could not be undone.'
    }
  }


  async function handleLeaveTrip() {
    if (!window.confirm('Leave this trip? Your past expense shares will remain in the trip history, but you will not be included in new expenses by default.')) {
      return
    }

    setLeaving(true)
    const result = await leaveTrip(tripId)
    setLeaving(false)

    if (!result.ok) {
      setError(result.message)
      return
    }

    router.replace('/trips')
    router.refresh()
  }

  async function copyInviteCode() {
    if (!trip?.inviteCode) return
    try {
      await navigator.clipboard.writeText(trip.inviteCode)
      setCopied('code')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      setError('Could not copy the code. You can select and copy it manually.')
    }
  }

  async function copyInviteLink() {
    if (!trip?.inviteCode) return
    const link = `${window.location.origin}/home?join=${encodeURIComponent(trip.inviteCode)}`
    try {
      await navigator.clipboard.writeText(link)
      setCopied('link')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      setError('Could not copy the invitation link. You can share the six-character code instead.')
    }
  }

  useEffect(() => {
    if (!trip || !member || member.status !== 'joined' || member.role !== 'admin' || trip.inviteCode) return

    let cancelled = false
    void tripService.ensureInviteCode(tripId).then((result) => {
      if (!cancelled && !result.ok) setError(result.message)
    })

    return () => {
      cancelled = true
    }
  }, [tripId, trip?.inviteCode, member?.role, member?.status])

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

  if (!trip) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center">
        <p role="alert" className="text-sm text-destructive">{error || 'This trip is not available.'}</p>
        <Link href="/trips" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to your journeys
        </Link>
      </main>
    )
  }

  const cover = trip.cover ?? { src: '/images/udaipur-lake.png', alt: `${trip.destination} travel cover` }
  const tabs: { id: TripWorkspaceTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'itinerary', label: 'Itinerary' },
    { id: 'expenses', label: 'Expenses' },
    { id: 'balances', label: 'Balances' },
    { id: 'people', label: 'People' },
  ]

  const invitePanel = trip.inviteCode && member?.status === 'joined' ? (
    <section className="rounded-[1.75rem] border border-primary/15 bg-secondary/45 p-5 shadow-soft sm:p-7">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Users className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-coral-ink">Bring your people along</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Invite your travellers</h2>
          <p className="mt-1 text-sm leading-relaxed text-secondary-foreground">
            Share this private code or link. Friends need a TripSplit account to join.
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-h-14 flex-1 items-center justify-center rounded-xl border border-primary/15 bg-card px-4">
          <span className="font-mono text-2xl font-bold tracking-[0.35em] text-primary">{trip.inviteCode}</span>
        </div>
        <button
          type="button"
          onClick={copyInviteCode}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-primary hover:bg-muted"
        >
          {copied === 'code' ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === 'code' ? 'Code copied' : 'Copy code'}
        </button>
        <button
          type="button"
          onClick={copyInviteLink}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          {copied === 'link' ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === 'link' ? 'Link copied' : 'Copy invite link'}
        </button>
      </div>
    </section>
  ) : null

  const peoplePanel = (
    <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-coral-ink">The group</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Travellers</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-primary">
            {members.filter((person) => person.status === 'joined').length} joined
          </span>
          {members.some((person) => person.status === 'left') && (
            <span className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {members.filter((person) => person.status === 'left').length} former
            </span>
          )}
        </div>
      </div>
      <ul className="mt-5 divide-y divide-border">
        {members.map((person) => (
          <li key={person.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <MemberAvatar name={person.name} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{person.name}</p>
              <p className="truncate text-xs text-muted-foreground">{person.email}</p>
              {person.joinedAt && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Joined {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(person.joinedAt))}
                </p>
              )}
              {person.leftAt && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Left {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(person.leftAt))}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {person.role === 'admin' && (
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">Admin</span>
              )}
              {person.status === 'left' && (
                <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-medium text-muted-foreground">Former</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )

  const routePanel = (
    <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
      <p className="eyebrow text-coral-ink">Your route</p>
      <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">The journey, stop by stop</h2>
      <ol className="mt-6 space-y-0">
        {stops.map((stop, index) => {
          const mode = stop.modeToNext ? TRAVEL_MODES[stop.modeToNext] : undefined
          const ModeIcon = mode?.icon
          return (
            <li key={stop.id} className="relative flex gap-4 pb-6 last:pb-0">
              <div className="flex w-8 shrink-0 flex-col items-center">
                <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary">{index + 1}</span>
                {index < stops.length - 1 && <span className="mt-1 w-px flex-1 bg-border" />}
              </div>
              <div className="min-w-0 flex-1 pb-2">
                <p className="font-serif text-xl font-semibold text-primary">{stop.name}</p>
                {(stop.arrivalAt || stop.departureAt || stop.stayDuration) && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[stop.arrivalAt ? `Arrives ${stop.arrivalAt.replace('T', ' ')}` : '', stop.departureAt ? `Departs ${stop.departureAt.replace('T', ' ')}` : '', stop.stayDuration ? `Stay: ${stop.stayDuration}` : ''].filter(Boolean).join(' · ')}
                  </p>
                )}
                {stop.notes && <p className="mt-1 text-sm text-muted-foreground">{stop.notes}</p>}
                {mode && ModeIcon && index < stops.length - 1 && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-secondary/60 px-3 py-1.5 text-xs font-medium text-secondary-foreground">
                    <ModeIcon className="size-3.5" aria-hidden="true" /> {mode.label} to next stop
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )

  const lifecyclePanel = member?.status === 'left' ? (
    <section className="rounded-2xl border border-border bg-muted/45 p-4">
      <p className="text-sm font-semibold text-foreground">You have left this trip.</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        You can still view trip history and past expense records. You will not be included in new expenses by default.
      </p>
    </section>
  ) : member?.role === 'admin' ? (
    <p className="text-xs text-muted-foreground">
      As Trip Admin, you cannot leave until ownership transfer is available.
    </p>
  ) : member?.status === 'joined' ? (
    <div className="flex justify-end">
      <button
        type="button"
        disabled={leaving}
        onClick={handleLeaveTrip}
        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/5 hover:text-destructive disabled:cursor-wait disabled:opacity-60"
      >
        {leaving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <LogOut className="size-4" aria-hidden="true" />}
        {leaving ? 'Leaving trip…' : 'Leave trip'}
      </button>
    </div>
  ) : null

  return (
    <div className="min-h-dvh bg-background pb-12">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-8">
          <Link href="/home" aria-label="TripSplit home"><Logo /></Link>
          <span className="rounded-full border border-primary/20 bg-secondary px-3 py-1 text-xs font-medium text-primary">Live trip</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-5 pt-6 md:px-8 md:pt-9">
        <Link href="/trips" className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to your journeys
        </Link>

        <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
          <div className="relative h-64 sm:h-[22rem]">
            <Image src={cover.src} alt={cover.alt} fill sizes="(min-width: 1024px) 960px, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-forest/95 via-forest/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <p className="mb-2 w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                {trip.status === 'closed' ? 'Completed journal' : 'Your trip journal'}
              </p>
              <h1 className="font-serif text-4xl font-semibold text-white sm:text-5xl">{trip.name}</h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-white/90">
                <MapPin className="size-4" aria-hidden="true" /> {trip.origin} <span>→</span> {trip.destination}
              </p>
            </div>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
            <div className="flex items-center gap-3">
              <CalendarDays className="size-5 text-primary" aria-hidden="true" />
              <div><p className="text-xs text-muted-foreground">Travel dates</p><p className="text-sm font-medium">{dateLabel(trip.startDate)} – {dateLabel(trip.endDate)}</p></div>
            </div>
            <div className="flex items-center gap-3">
              <Coins className="size-5 text-primary" aria-hidden="true" />
              <div><p className="text-xs text-muted-foreground">Base currency</p><p className="text-sm font-medium">{trip.baseCurrency}</p></div>
            </div>
            <div className="flex items-center gap-3">
              <Users className="size-5 text-primary" aria-hidden="true" />
              <div><p className="text-xs text-muted-foreground">Your role</p><p className="text-sm font-medium">{member?.role === 'admin' ? 'Trip Admin' : 'Member'}</p></div>
            </div>
          </div>
        </section>

        <nav aria-label="Trip workspace sections" className="sticky top-16 z-30 -mx-5 overflow-x-auto border-b border-border bg-background/95 px-5 py-2 backdrop-blur-md md:mx-0 md:rounded-2xl md:border md:bg-card md:px-2">
          <div className="flex min-w-max gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-current={activeTab === tab.id ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${activeTab === tab.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        {ledgerError && (
          <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {ledgerError}
          </p>
        )}

        {activeTab === 'overview' && (
          <div className="flex flex-col gap-6">
            {trip.description && (
              <p className="rounded-2xl border border-border bg-card p-5 text-sm leading-relaxed text-muted-foreground">{trip.description}</p>
            )}
            {invitePanel}
            {peoplePanel}
            {routePanel}
            {lifecyclePanel}
            <section className="rounded-[1.75rem] border border-dashed border-primary/25 bg-secondary/35 p-5 sm:p-6">
              <p className="font-serif text-xl font-semibold text-primary">Your trip is safely saved.</p>
              <p className="mt-1 text-sm leading-relaxed text-secondary-foreground">
                Trip details, route, people and shared expenses are synchronised through Firestore.
              </p>
            </section>
          </div>
        )}

        {activeTab === 'itinerary' && routePanel}

        {activeTab === 'people' && (
          <div className="flex flex-col gap-6">
            {invitePanel}
            {peoplePanel}
            {lifecyclePanel}
          </div>
        )}

        {activeTab === 'expenses' && (
          ledgerLoading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Syncing shared expenses…
            </div>
          ) : (
            <ExpensesTab
              expenses={expenses}
              members={workspaceMembers}
              currency={trip.baseCurrency}
              readOnly={!activeMember}
              currentUserId={authUser?.uid}
              isAdmin={Boolean(isTripAdmin)}
              onSaveExpenses={() => undefined}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )
        )}

        {activeTab === 'balances' && (
          ledgerLoading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Updating group balances…
            </div>
          ) : (
            <BalancesTab
              report={report}
              members={workspaceMembers}
              settlements={settlements}
              onRecord={handleRecordSettlement}
              onVoid={handleVoidSettlement}
              onSelectTab={setActiveTab}
              currentUserId={authUser?.uid}
              isAdmin={Boolean(isTripAdmin)}
              canSettle={Boolean(activeMember)}
            />
          )
        )}
      </main>
    </div>
  )
}
