import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'

import type { BalanceSide, CurrencyBalanceSummary } from '@/lib/dashboard/balances'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

export function BalancesSummary({ balances }: { balances: CurrencyBalanceSummary[] | null }) {
  return (
    <section id="balances" aria-labelledby="balances-title" className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="balances-title" className="font-serif text-3xl font-semibold text-primary">
          Your balances
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          What&apos;s still unsettled, trip by trip — not what you&apos;ve spent.
        </p>
      </div>

      {balances === null ? (
        <p role="status" className="rounded-2xl border border-dashed border-border px-5 py-6 text-sm leading-relaxed text-muted-foreground">
          We couldn&apos;t load your balances just now. Nothing has changed — try again in a moment.
        </p>
      ) : balances.length === 0 ? (
        <p className="rounded-2xl bg-secondary/60 px-5 py-6 text-sm leading-relaxed text-secondary-foreground">
          You&apos;re all square. Balances appear here once your group starts sharing expenses.
        </p>
      ) : (
        balances.map((summary) => (
          <div key={summary.currency} className="grid grid-cols-2 gap-3">
            <BalanceTile label="Owed to you" side={summary.owedToYou} currency={summary.currency} tone="sage" />
            <BalanceTile label="You owe" side={summary.youOwe} currency={summary.currency} tone="coral" />
          </div>
        ))
      )}
    </section>
  )
}

function BalanceTile({
  label,
  side,
  currency,
  tone,
}: {
  label: string
  side: BalanceSide
  currency: string
  tone: 'sage' | 'coral'
}) {
  const Icon = tone === 'sage' ? ArrowDownLeft : ArrowUpRight
  const tripCount = side.trips.length
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-3xl p-4 sm:p-5',
        tone === 'sage' ? 'bg-secondary text-secondary-foreground' : 'bg-coral/15 text-forest',
      )}
    >
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Icon className={cn('size-4', tone === 'coral' && 'text-coral-ink')} aria-hidden="true" />
        {label}
      </p>
      <p className="font-serif text-3xl font-semibold tabular-nums">{formatMoney(side.totalMinor, currency)}</p>
      <p className="text-xs leading-relaxed opacity-80">
        {tripCount === 0
          ? 'Nothing outstanding'
          : tripCount === 1
            ? side.trips[0].tripName
            : `Across ${tripCount} trips`}
      </p>
    </div>
  )
}
