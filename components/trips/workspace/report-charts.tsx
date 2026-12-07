import { formatMinorAmount } from '@/lib/trips/expenses'
import type { MemberBalance } from '@/lib/trips/balances'
import type { CategoryTotal, DayTotal } from '@/lib/trips/report'
import type { ExpenseCategory } from '@/lib/types/trip'

export const CATEGORY_META: Record<ExpenseCategory, { label: string; color: string }> = {
  stay: { label: 'Stay', color: 'var(--ts-forest)' },
  food: { label: 'Food & drinks', color: 'var(--ts-coral)' },
  transport: { label: 'Transport', color: '#6f9c86' },
  activities: { label: 'Activities', color: '#c9a24b' },
  shopping: { label: 'Shopping', color: 'var(--ts-grey)' },
  other: { label: 'Other', color: '#a9c4b1' },
}

function percent(part: number, whole: number) {
  return whole > 0 ? (part / whole) * 100 : 0
}

function shortDay(date: string) {
  const parsed = new Date(`${date}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return date || 'No date'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(parsed)
}

export function CategoryDonut({
  categories,
  totalMinor,
  currency,
}: {
  categories: CategoryTotal[]
  totalMinor: number
  currency: string
}) {
  let offset = 0
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center" data-testid="report-category-chart">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 42 42" className="size-full -rotate-90" role="img" aria-label="Spending by category">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--muted)" strokeWidth="5" />
          {categories.map((item) => {
            const share = percent(item.amountMinor, totalMinor)
            const segment = (
              <circle
                key={item.category}
                cx="21"
                cy="21"
                r="15.915"
                fill="none"
                stroke={CATEGORY_META[item.category].color}
                strokeWidth="5"
                strokeDasharray={`${share} ${100 - share}`}
                strokeDashoffset={-offset}
              />
            )
            offset += share
            return segment
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Total</p>
          <p className="font-serif text-base font-semibold text-primary">{formatMinorAmount(totalMinor, currency)}</p>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-2.5">
        {categories.map((item) => (
          <li key={item.category} data-testid={`report-category-${item.category}`} className="flex items-center gap-3 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_META[item.category].color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-foreground">{CATEGORY_META[item.category].label}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{Math.round(percent(item.amountMinor, totalMinor))}%</span>
            <span className="w-24 text-right font-medium tabular-nums text-foreground">{formatMinorAmount(item.amountMinor, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DayTrend({ days, currency }: { days: DayTotal[]; currency: string }) {
  const peak = Math.max(...days.map((day) => day.amountMinor), 1)
  return (
    <div className="overflow-x-auto [scrollbar-width:thin]" data-testid="report-day-chart">
      <ol className="flex h-52 min-w-max items-end gap-3 pt-6">
        {days.map((day) => (
          <li key={day.date} className="flex h-full w-16 flex-col items-center justify-end gap-2" title={`${shortDay(day.date)} · ${formatMinorAmount(day.amountMinor, currency)}`}>
            <span className="text-[10px] font-medium tabular-nums text-muted-foreground">{formatMinorAmount(day.amountMinor, currency)}</span>
            <span
              className="w-9 rounded-t-lg bg-primary transition-[height] duration-500"
              style={{ height: `${Math.max(4, percent(day.amountMinor, peak) * 0.7)}%` }}
              aria-hidden="true"
            />
            <span className="text-xs text-muted-foreground">{shortDay(day.date)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function PaidVersusShare({
  balances,
  nameOf,
  currency,
}: {
  balances: MemberBalance[]
  nameOf: (memberId: string) => string
  currency: string
}) {
  const peak = Math.max(...balances.flatMap((balance) => [balance.paidMinor, balance.shareMinor]), 1)
  return (
    <ul className="space-y-5" data-testid="report-paid-vs-share">
      {balances.map((balance) => (
        <li key={balance.memberId} data-testid={`report-member-${balance.memberId}`}>
          <p className="text-sm font-semibold text-foreground">{nameOf(balance.memberId)}</p>
          {[
            { label: 'Paid', value: balance.paidMinor, color: 'bg-primary' },
            { label: 'Share', value: balance.shareMinor, color: 'bg-coral' },
          ].map((bar) => (
            <div key={bar.label} className="mt-1.5 flex items-center gap-3 text-xs">
              <span className="w-10 shrink-0 text-muted-foreground">{bar.label}</span>
              <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <span className={`block h-full rounded-full ${bar.color}`} style={{ width: `${percent(bar.value, peak)}%` }} />
              </span>
              <span className="w-24 shrink-0 text-right font-medium tabular-nums text-foreground">{formatMinorAmount(bar.value, currency)}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}
