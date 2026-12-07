'use client'

import { ArrowRight, CalendarDays, Coins, MapPin, Users, Wallet } from 'lucide-react'

import { MemberAvatar, MemberAvatarStack } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { formatMinorAmount } from '@/lib/trips/expenses'
import type { StoredDemoTrip } from '@/lib/demo/trip-storage'
import type { TripWorkspaceTab } from '@/components/trips/workspace/trip-workspace-shell'

function dateLabel(value: string) {
  if (!value) return 'Date not set'
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function tripDuration(start: string, end: string) {
  if (!start || !end) return 0
  const from = new Date(`${start}T00:00:00Z`).getTime()
  const to = new Date(`${end}T00:00:00Z`).getTime()
  return Math.max(1, Math.floor((to - from) / 86_400_000) + 1)
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof CalendarDays
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <p className="mt-4 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-serif text-2xl font-semibold text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  )
}

export function OverviewTab({
  record,
  onSelectTab,
}: {
  record: StoredDemoTrip
  onSelectTab: (tab: TripWorkspaceTab) => void
}) {
  const { trip } = record
  const stops = [...trip.stops].sort((a, b) => a.order - b.order)
  const totalExpenses = record.expenses.reduce((total, expense) => total + expense.amountMinor, 0)
  const recentExpenses = [...record.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const dayCount = tripDuration(trip.startDate, trip.endDate)
  const currency = trip.baseCurrency

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={CalendarDays} label="Duration" value={String(dayCount)} detail={dayCount === 1 ? 'travel day' : 'travel days'} />
        <StatCard icon={MapPin} label="Route" value={String(stops.length)} detail={stops.length === 1 ? 'planned stop' : 'planned stops'} />
        <StatCard icon={Users} label="Group" value={String(record.members.length)} detail="planned travellers" />
        <StatCard icon={Wallet} label="Expenses" value={formatMinorAmount(totalExpenses, currency)} detail={`${record.expenses.length} recorded`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(17rem,0.85fr)]">
        <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-coral-ink">The journey</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Route preview</h2>
              <p className="mt-1 text-sm text-muted-foreground">{stops.length} stops along your journey</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => onSelectTab('itinerary')}>
              Edit route <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </div>

          <ol className="mt-6 flex flex-col">
            {stops.slice(0, 4).map((stop, index) => (
              <li key={stop.id} className="relative flex gap-3">
                <div className="flex w-7 shrink-0 flex-col items-center">
                  <span className="z-10 flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                    {index + 1}
                  </span>
                  {index < Math.min(stops.length, 4) - 1 && <span className="my-1 w-px flex-1 bg-border" />}
                </div>
                <div className="min-w-0 flex-1 pb-5">
                  <p className="font-medium text-foreground">{stop.name}</p>
                  {stop.notes && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{stop.notes}</p>}
                </div>
              </li>
            ))}
          </ol>
          {stops.length > 4 && (
            <p className="ml-10 text-xs text-muted-foreground">+ {stops.length - 4} more stops in your itinerary</p>
          )}
          {stops.length === 0 && <p className="mt-5 text-sm text-muted-foreground">No stops have been added yet.</p>}
        </section>

        <div className="flex flex-col gap-6">
          <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-coral-ink">Your group</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Travellers</h2>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label="Manage travellers" onClick={() => onSelectTab('people')}>
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <MemberAvatarStack names={record.members.slice(0, 4).map((member) => member.name)} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{record.members.length} planned</p>
                <p className="text-xs text-muted-foreground">
                  {record.members.filter((member) => member.status === 'pending-invite').length} awaiting invite
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-3 border-t border-border pt-4">
              {record.members.slice(0, 3).map((member) => (
                <div key={member.id} className="flex items-center gap-2.5">
                  <MemberAvatar name={member.name} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">{member.role === 'admin' ? 'Trip admin' : member.status === 'joined' ? 'Traveller' : 'Invite not sent'}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-coral-ink">Shared spending</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Expenses</h2>
              </div>
              <Coins className="size-5 text-primary" aria-hidden="true" />
            </div>
            {recentExpenses.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {recentExpenses.map((expense) => (
                  <li key={expense.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{expense.title}</p>
                      <p className="text-xs text-muted-foreground">{expense.date}</p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">{formatMinorAmount(expense.amountMinor, expense.currency)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">No expenses yet. Add the first shared cost when your plans begin to take shape.</p>
            )}
            <Button className="mt-5 w-full" variant="outline" onClick={() => onSelectTab('expenses')}>
              View expenses <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </section>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-[1.75rem] border border-dashed border-primary/25 bg-secondary/35 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="max-w-xl">
          <p className="font-serif text-xl font-semibold text-primary">A good trip is a shared plan.</p>
          <p className="mt-1 text-sm leading-relaxed text-secondary-foreground">
            Your group can shape the route, keep track of the details and record shared costs in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onSelectTab('itinerary')}>Plan the route</Button>
          <Button onClick={() => onSelectTab('expenses')}>Add an expense</Button>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Travel dates: {dateLabel(trip.startDate)} – {dateLabel(trip.endDate)} · Amounts shown in {currency}.
      </p>
    </div>
  )
}
