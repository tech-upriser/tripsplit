'use client'

import {
  ArrowLeft,
  CalendarDays,
  ChartPie,
  Coins,
  LayoutDashboard,
  Map,
  MapPin,
  Scale,
  Users,
  Wallet,
} from 'lucide-react'
import { TripCoverImage } from '@/components/shared/trip-cover-image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { Logo } from '@/components/brand/logo'
import { BalancesTab } from '@/components/trips/workspace/balances-tab'
import { ExpensesTab } from '@/components/trips/workspace/expenses-tab'
import { TripDetailsDialog } from '@/components/trips/workspace/trip-details-dialog'
import { ItineraryTab } from '@/components/trips/workspace/itinerary-tab'
import { OverviewTab } from '@/components/trips/workspace/overview-tab'
import { PeopleTab } from '@/components/trips/workspace/people-tab'
import { ReportTab } from '@/components/trips/workspace/report-tab'
import { buttonVariants } from '@/components/ui/button'
import { getStoredDemoTrip, updateStoredDemoTrip, type StoredDemoTrip } from '@/lib/demo/trip-storage'
import type { LedgerInput } from '@/lib/trips/balances'
import { buildTripReport } from '@/lib/trips/report'
import { recordSuggestedSettlement, voidSettlement, type SettlementMutationResult } from '@/lib/trips/settlements'
import type { TripExpense } from '@/lib/types/expense'
import type { SuggestedTransfer } from '@/lib/types/settlement'
import type { CreateTripInput, TripWorkspaceMember } from '@/lib/types/trip'

export type TripWorkspaceTab = 'overview' | 'itinerary' | 'expenses' | 'balances' | 'report' | 'people'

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

function isWorkspaceTab(value: string): value is TripWorkspaceTab {
  return WORKSPACE_TABS.some((tab) => tab.id === value)
}

function ledgerOf(record: StoredDemoTrip): LedgerInput {
  return {
    currency: record.trip.baseCurrency,
    members: record.members,
    expenses: record.expenses,
    settlements: record.settlements,
  }
}

function formatDate(value: string) {
  if (!value) return 'Date not set'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function WorkspaceLoading() {
  return (
    <main className="min-h-dvh bg-background px-5 py-8">
      <div className="mx-auto max-w-6xl animate-pulse space-y-6">
        <div className="h-8 w-36 rounded bg-muted" />
        <div className="h-64 rounded-[2rem] bg-muted" />
        <div className="h-16 rounded-2xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-56 rounded-2xl bg-muted" />
          <div className="h-56 rounded-2xl bg-muted" />
        </div>
      </div>
    </main>
  )
}

function WorkspaceMissing() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
        <MapPin className="size-7" aria-hidden="true" />
      </div>
      <p className="eyebrow text-coral-ink">Trip workspace</p>
      <h1 className="max-w-md font-serif text-3xl font-semibold text-primary">
        We couldn’t find this trip.
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        This trip may have been removed or created on another device. Return to your journeys to open another trip or start a new one.
      </p>
      <Link href="/trips" className={buttonVariants({ size: 'touch' })}>
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        Back to your journeys
      </Link>
    </main>
  )
}

function WorkspaceHero({ record }: { record: StoredDemoTrip }) {
  const { trip } = record
  const cover = trip.cover ?? {
    src: '/images/udaipur-lake.png',
    alt: `${trip.destination} travel cover`,
  }
  const plannedPeople = record.members.length

  return (
    <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
      <div className="relative h-64 sm:h-[22rem]">
        <TripCoverImage
          src={cover.src}
          alt={cover.alt}
          fill
          priority
          sizes="(min-width: 1024px) 1100px, 100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest/95 via-forest/35 to-forest/5" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-5 sm:p-8">
          <span className="w-fit rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
            {record.status === 'closed' ? 'Trip closed · Final report ready' : 'Trip workspace · Planning'}
          </span>
          <h1 className="max-w-3xl font-serif text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            {trip.name}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-white/90 sm:text-base">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span>{trip.origin}</span>
            <span aria-hidden="true">→</span>
            <span>{trip.destination}</span>
          </p>
        </div>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
            <CalendarDays className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Travel dates</p>
            <p className="text-sm font-medium text-foreground">{formatDate(trip.startDate)} – {formatDate(trip.endDate)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
            <Coins className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">Base currency</p>
            <p className="text-sm font-medium text-foreground">{trip.baseCurrency}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">Planned travellers</p>
            <p className="text-sm font-medium text-foreground">{plannedPeople} {plannedPeople === 1 ? 'person' : 'people'}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function WorkspaceNavigation({
  activeTab,
  onChange,
}: {
  activeTab: TripWorkspaceTab
  onChange: (tab: TripWorkspaceTab) => void
}) {
  return (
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
              onClick={() => onChange(tab.id)}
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
  )
}

export function TripWorkspaceShell({
  tripId,
  initialTab = 'overview',
}: {
  tripId: string
  initialTab?: string
}) {
  const router = useRouter()
  const [record, setRecord] = useState<StoredDemoTrip | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [activeTab, setActiveTab] = useState<TripWorkspaceTab>(
    isWorkspaceTab(initialTab) ? initialTab : 'overview',
  )
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    setRecord(getStoredDemoTrip(tripId) ?? null)
    setLoaded(true)
  }, [tripId])

  useEffect(() => {
    setActiveTab(isWorkspaceTab(initialTab) ? initialTab : 'overview')
  }, [initialTab])

  function changeTab(tab: TripWorkspaceTab) {
    setActiveTab(tab)
    setFeedback('')
    const query = tab === 'overview' ? '' : `?tab=${tab}`
    router.push(`/trips/${encodeURIComponent(tripId)}${query}`, { scroll: false })
  }

  function persist(update: (current: StoredDemoTrip) => StoredDemoTrip) {
    try {
      const updated = updateStoredDemoTrip(tripId, update)
      setRecord(updated)
      setFeedback('Changes saved.')
      return updated
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'This change could not be saved.')
      return null
    }
  }

  function saveTrip(trip: CreateTripInput) {
    persist((current) => ({ ...current, trip }))
  }

  function saveMembers(members: TripWorkspaceMember[]) {
    persist((current) => ({
      ...current,
      members,
      trip: {
        ...current.trip,
        inviteEmails: members
          .filter((member) => member.status === 'pending-invite')
          .map((member) => member.email)
          .filter((email): email is string => Boolean(email)),
      },
    }))
  }

  function saveExpenses(expenses: TripExpense[]) {
    persist((current) => ({ ...current, expenses }))
  }

  function applySettlement(run: (current: StoredDemoTrip) => SettlementMutationResult): string | null {
    const outcome: { result?: SettlementMutationResult } = {}
    const saved = persist((current) => {
      const result = run(current)
      outcome.result = result
      return result.ok ? { ...current, settlements: result.settlements } : current
    })
    if (!saved) return 'This change could not be saved.'
    if (outcome.result && !outcome.result.ok) {
      setFeedback(outcome.result.message)
      return outcome.result.message
    }
    return null
  }

  function recordSettlement(transfer: SuggestedTransfer) {
    const now = new Date()
    return applySettlement((current) =>
      recordSuggestedSettlement(ledgerOf(current), transfer, {
        id: `settlement-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        now: now.toISOString(),
        date: now.toLocaleDateString('en-CA'),
      }),
    )
  }

  function undoSettlement(settlementId: string) {
    return applySettlement((current) => voidSettlement(current.settlements, settlementId, new Date().toISOString()))
  }

  function setClosed(closed: boolean) {
    persist((current) => ({
      ...current,
      status: closed ? 'closed' : 'active',
      closedAt: closed ? new Date().toISOString() : undefined,
    }))
  }

  const report = useMemo(() => (record ? buildTripReport(ledgerOf(record)) : null), [record])

  if (!loaded) return <WorkspaceLoading />
  if (!record || !report) return <WorkspaceMissing />

  return (
    <div className="min-h-dvh bg-background pb-12">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-8">
          <Link href="/home" aria-label="Back to TripSplit home" className="shrink-0">
            <Logo />
          </Link>
          <Link
            href="/trips"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            All journeys
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-6 md:px-8 md:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/trips"
            className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to your journeys
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">Created {formatDate(record.createdAt.slice(0, 10))}</span>
            <TripDetailsDialog trip={record.trip} onSave={saveTrip} currencyLocked={record.expenses.length > 0} />
          </div>
        </div>

        <WorkspaceHero record={record} />
        <WorkspaceNavigation activeTab={activeTab} onChange={changeTab} />

        {feedback && (
          <p role="status" className="rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
            {feedback}
          </p>
        )}

        {activeTab === 'overview' && <OverviewTab record={record} onSelectTab={changeTab} />}
        {activeTab === 'itinerary' && <ItineraryTab trip={record.trip} onSaveTrip={saveTrip} />}
        {activeTab === 'people' && <PeopleTab
            members={record.members}
            lockedMemberIds={[
              ...record.expenses.flatMap((expense) => [
                expense.paidByMemberId,
                ...expense.splits.map((split) => split.memberId),
              ]),
              ...record.settlements.flatMap((settlement) => [
                settlement.fromMemberId,
                settlement.toMemberId,
              ]),
            ]}
            onSaveMembers={saveMembers}
          />}
        {activeTab === 'expenses' && (
          <ExpensesTab
            expenses={record.expenses}
            members={record.members}
            currency={record.trip.baseCurrency}
            readOnly={record.status === 'closed'}
            onSaveExpenses={saveExpenses}
          />
        )}
        {activeTab === 'balances' && (
          <BalancesTab
            report={report}
            members={record.members}
            settlements={record.settlements}
            onRecord={recordSettlement}
            onVoid={undoSettlement}
            onSelectTab={changeTab}
          />
        )}
        {activeTab === 'report' && (
          <ReportTab
            report={report}
            members={record.members}
            closed={record.status === 'closed'}
            onSetClosed={setClosed}
            onSelectTab={changeTab}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">A trip journal by TripSplit</p>
          <Link
            href="/trips"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Return to your journeys
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </main>
    </div>
  )
}
