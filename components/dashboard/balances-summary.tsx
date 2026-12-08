import { AlertTriangle, ArrowDownLeft, ArrowUpRight, RotateCw } from 'lucide-react'
import Link from 'next/link'

import type { BalanceSide, CurrencyBalanceSummary } from '@/lib/dashboard/balances'
import { formatMoney } from '@/lib/format'
import type { TripLedgerIssue } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

export function BalancesSummary({
  balances,
  ledgerIssues = [],
  errorMessage,
  onRetry,
}: {
  balances: CurrencyBalanceSummary[] | null
  ledgerIssues?: TripLedgerIssue[]
  errorMessage?: string | null
  onRetry?: () => void
}) {
  const hasIssues = ledgerIssues.length > 0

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
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-dashed border-border px-5 py-6 text-sm leading-relaxed text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            {errorMessage || "We couldn't load your balances just now. Nothing has changed — try again in a moment."}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <RotateCw className="size-3.5" aria-hidden="true" />
              Try again
            </button>
          )}
        </div>
      ) : balances.length === 0 ? (
        hasIssues ? (
          <LedgerIssuesNotice issues={ledgerIssues} />
        ) : (
          <p className="rounded-2xl bg-secondary/60 px-5 py-6 text-sm leading-relaxed text-secondary-foreground">
            You&apos;re all square. Balances appear here once your group starts sharing expenses.
          </p>
        )
      ) : (
        <>
          {balances.map((summary) => (
            <div key={summary.currency} className="grid grid-cols-2 gap-3">
              <BalanceTile label="Owed to you" side={summary.owedToYou} currency={summary.currency} tone="sage" />
              <BalanceTile label="You owe" side={summary.youOwe} currency={summary.currency} tone="coral" />
            </div>
          ))}
          {hasIssues && <LedgerIssuesNotice issues={ledgerIssues} />}
        </>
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
      {tripCount === 0 ? (
        <p className="text-xs leading-relaxed opacity-80">Nothing outstanding</p>
      ) : tripCount === 1 ? (
        <p className="text-xs leading-relaxed opacity-80">
          <Link
            href={`/trips/${encodeURIComponent(side.trips[0]!.tripId)}?tab=balances`}
            className="underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {side.trips[0]!.tripName}
          </Link>
        </p>
      ) : (
        <div className="flex flex-col gap-1 text-xs leading-relaxed opacity-85">
          <p className="font-medium">Across {tripCount} trips</p>
          <ul className="flex flex-col gap-0.5">
            {side.trips.map((trip) => (
              <li key={trip.tripId} className="flex items-baseline justify-between gap-2">
                <Link
                  href={`/trips/${encodeURIComponent(trip.tripId)}?tab=balances`}
                  className="truncate underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {trip.tripName}
                </Link>
                <span className="shrink-0 tabular-nums">{formatMoney(trip.amountMinor, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function LedgerIssuesNotice({ issues }: { issues: TripLedgerIssue[] }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-2xl border border-dashed border-coral/45 bg-coral/10 px-4 py-3.5 text-xs leading-relaxed text-forest"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coral-ink" aria-hidden="true" />
      <p>
        Some ledger entries need review and were excluded from your totals:{' '}
        {issues.map((issue, index) => (
          <span key={issue.tripId}>
            {index > 0 && ', '}
            <Link
              href={`/trips/${encodeURIComponent(issue.tripId)}?tab=balances`}
              className="font-semibold underline underline-offset-2"
            >
              {issue.tripName}
            </Link>
          </span>
        ))}
        .
      </p>
    </div>
  )
}
