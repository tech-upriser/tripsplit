'use client'

import { ArrowRight, ChartPie, Lock, LockOpen } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { CategoryDonut, DayTrend, PaidVersusShare } from '@/components/trips/workspace/report-charts'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatMinorAmount } from '@/lib/trips/expenses'
import type { TripReport } from '@/lib/trips/report'
import type { TripWorkspaceMember } from '@/lib/types/trip'
import type { TripWorkspaceTab } from '@/components/trips/workspace/trip-workspace-shell'

function Panel({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
      <p className="eyebrow text-coral-ink">{eyebrow}</p>
      <h3 className="mt-1 font-serif text-2xl font-semibold text-primary">{title}</h3>
      <div className="mt-6">{children}</div>
    </section>
  )
}

export function ReportTab({
  report,
  members,
  closed,
  onSetClosed,
  onSelectTab,
}: {
  report: TripReport
  members: TripWorkspaceMember[]
  closed: boolean
  onSetClosed?: (closed: boolean) => void | Promise<void>
  onSelectTab: (tab: TripWorkspaceTab) => void
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { summary, categories, days, plan } = report
  const currency = summary.currency
  const nameOf = (memberId: string) => members.find((member) => member.id === memberId)?.name ?? 'Former member'
  const sharers = summary.balances.filter((balance) => balance.shareMinor > 0).length
  const hasSpending = summary.includedExpenseCount > 0

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="max-w-xl">
          <p className="eyebrow text-coral-ink">{closed ? 'Final report' : 'Report so far'}</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">
            {closed ? 'The trip, added up' : 'How the trip is adding up'}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground" data-testid="report-status-text">
            {closed
              ? 'This trip is closed. Expenses are locked and the settlement below is final.'
              : 'These figures update with every expense. Close the trip when travel is over to lock expenses and settle.'}
          </p>
        </div>
        {onSetClosed && (closed ? (
          <Button variant="outline" size="touch" data-testid="reopen-trip-button" onClick={() => { void onSetClosed(false) }}>
            <LockOpen data-icon="inline-start" aria-hidden="true" /> Reopen trip
          </Button>
        ) : (
          <Button size="touch" data-testid="close-trip-button" onClick={() => setConfirmOpen(true)}>
            <Lock data-icon="inline-start" aria-hidden="true" /> Close trip
          </Button>
        ))}
      </section>

      {!hasSpending ? (
        <section data-testid="report-empty-state" className="rounded-[1.75rem] border border-dashed border-border bg-card px-5 py-14 text-center shadow-soft">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
            <ChartPie className="size-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 font-serif text-2xl font-semibold text-primary">No spending to report yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Charts for categories, days and each traveller appear as soon as the first expense is recorded.
          </p>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Total trip cost', value: formatMinorAmount(summary.totalSpentMinor, currency), testId: 'report-total-cost' },
              { label: 'Expenses', value: String(summary.includedExpenseCount), testId: 'report-expense-count' },
              { label: 'People sharing costs', value: String(sharers), testId: 'report-sharer-count' },
              { label: 'Payments to settle', value: String(plan.length), testId: 'report-payment-count' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
                <p data-testid={stat.testId} className="mt-2 font-serif text-2xl font-semibold text-primary">{stat.value}</p>
              </div>
            ))}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel eyebrow="Where it went" title="By category">
              <CategoryDonut categories={categories} totalMinor={summary.totalSpentMinor} currency={currency} />
            </Panel>
            <Panel eyebrow="Day by day" title="Spending trend">
              <DayTrend days={days} currency={currency} />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel eyebrow="Per person" title="Paid versus share">
              <PaidVersusShare balances={summary.balances} nameOf={nameOf} currency={currency} />
            </Panel>
            <Panel eyebrow="Fewest payments" title="Settlement plan">
              {plan.length > 0 ? (
                <ul className="space-y-3" data-testid="report-settlement-plan">
                  {plan.map((transfer) => (
                    <li key={`${transfer.fromMemberId}-${transfer.toMemberId}`} data-testid="report-settlement-row" className="flex items-center justify-between gap-3 rounded-2xl bg-secondary/45 px-4 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-semibold">{nameOf(transfer.fromMemberId)}</span> pays{' '}
                        <span className="font-semibold">{nameOf(transfer.toMemberId)}</span>
                      </span>
                      <span className="shrink-0 font-serif text-base font-semibold tabular-nums text-primary">{formatMinorAmount(transfer.amountMinor, currency)}</span>
                    </li>
                  ))}
                </ul>
              ) : summary.reconciled ? (
                <p className="text-sm text-muted-foreground" data-testid="report-settled-text">Everyone is settled up. No payments are needed.</p>
              ) : (
                <p className="text-sm text-destructive" data-testid="report-unreconciled-text">Payment plan unavailable until flagged ledger entries are resolved.</p>
              )}
              <Button className="mt-5 w-full" variant="outline" data-testid="report-open-balances-button" onClick={() => onSelectTab('balances')}>
                Record payments in Balances <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            </Panel>
          </div>
        </>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Close this trip?</DialogTitle>
            <DialogDescription>
              Expenses will be locked so the final report and settlement stay fixed. Payments can still be marked as paid, and you can reopen the trip at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" data-testid="close-trip-cancel-button" onClick={() => setConfirmOpen(false)}>Keep it open</Button>
            <Button
              type="button"
              data-testid="close-trip-confirm-button"
              onClick={async () => {
                await onSetClosed?.(true)
                setConfirmOpen(false)
              }}
            >
              Close trip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
