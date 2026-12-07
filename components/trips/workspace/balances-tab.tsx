'use client'

import { AlertTriangle, ArrowRight, Check, HandCoins, History, LoaderCircle, Scale, Undo2 } from 'lucide-react'
import { useState } from 'react'

import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import { balanceDirection } from '@/lib/trips/balances'
import { formatMinorAmount } from '@/lib/trips/expenses'
import type { TripReport } from '@/lib/trips/report'
import type { SuggestedTransfer, TripSettlement } from '@/lib/types/settlement'
import type { TripWorkspaceMember } from '@/lib/types/trip'
import type { TripWorkspaceTab } from '@/components/trips/workspace/trip-workspace-shell'

const DIRECTION_COPY = {
  owed: { label: 'gets back', tone: 'text-success' },
  owes: { label: 'owes', tone: 'text-coral-ink' },
  settled: { label: 'settled up', tone: 'text-muted-foreground' },
} as const

export function BalancesTab({
  report,
  members,
  settlements,
  readOnly = false,
  readOnlyReason,
  currentUserId,
  isAdmin = false,
  onRecord,
  onVoid,
  onSelectTab,
}: {
  report: TripReport
  members: TripWorkspaceMember[]
  settlements: TripSettlement[]
  readOnly?: boolean
  readOnlyReason?: string
  currentUserId?: string
  isAdmin?: boolean
  onRecord: (transfer: SuggestedTransfer) => Promise<string | null> | string | null
  onVoid: (settlementId: string) => Promise<string | null> | string | null
  onSelectTab: (tab: TripWorkspaceTab) => void
}) {
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [recordingKey, setRecordingKey] = useState<string | null>(null)
  const [voidingId, setVoidingId] = useState<string | null>(null)

  const { summary, plan } = report
  const currency = summary.currency
  const nameOf = (memberId: string) => members.find((member) => member.id === memberId)?.name ?? 'Former member'
  const history = [...settlements].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const issueTitles = [...new Set(summary.expenseIssues.map((issue) => issue.title))]
  const settlementIssues = summary.settlementIssues

  function canVoidSettlement(settlement: TripSettlement) {
    if (readOnly) return false
    if (!currentUserId) return true
    return isAdmin || settlement.createdBy === currentUserId
  }

  async function handleRecord(transfer: SuggestedTransfer) {
    if (readOnly || recordingKey || voidingId) return
    const key = `${transfer.fromMemberId}-${transfer.toMemberId}`
    setRecordingKey(key)
    setError('')
    setStatusMessage('')
    try {
      const result = await onRecord(transfer)
      if (result) {
        setError(result)
      } else {
        setStatusMessage(
          `Recorded payment of ${formatMinorAmount(transfer.amountMinor, currency)} from ${nameOf(transfer.fromMemberId)} to ${nameOf(transfer.toMemberId)}.`,
        )
      }
    } catch (recordError) {
      setError(recordError instanceof Error ? recordError.message : 'This payment could not be recorded.')
    } finally {
      setRecordingKey(null)
    }
  }

  async function handleVoid(settlement: TripSettlement) {
    if (readOnly || recordingKey || voidingId) return
    setVoidingId(settlement.id)
    setError('')
    setStatusMessage('')
    try {
      const result = await onVoid(settlement.id)
      if (result) {
        setError(result)
      } else {
        setStatusMessage(
          `Undid payment of ${formatMinorAmount(settlement.amountMinor, settlement.currency)} from ${nameOf(settlement.fromMemberId)} to ${nameOf(settlement.toMemberId)}. Balances recalculated.`,
        )
      }
    } catch (voidError) {
      setError(voidError instanceof Error ? voidError.message : 'This payment could not be undone.')
    } finally {
      setVoidingId(null)
    }
  }

  if (summary.includedExpenseCount === 0 && settlements.length === 0 && issueTitles.length === 0 && settlementIssues.length === 0) {
    return (
      <section data-testid="balances-empty-state" className="rounded-[1.75rem] border border-dashed border-border bg-card px-5 py-14 text-center shadow-soft">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Scale className="size-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-serif text-2xl font-semibold text-primary">Nothing to balance yet</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Once the group records a shared cost, everyone’s running balance and the simplest way to settle appear here.
        </p>
        {!readOnly && (
          <Button className="mt-5" data-testid="balances-add-expense-button" onClick={() => onSelectTab('expenses')}>
            Add an expense <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        )}
      </section>
    )
  }

  const busy = recordingKey !== null || voidingId !== null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex flex-col gap-6">
        {issueTitles.length > 0 && (
          <div role="alert" data-testid="balances-expense-issues" className="flex gap-3 rounded-2xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {issueTitles.length === 1 ? 'One expense is' : `${issueTitles.length} expenses are`} left out of these balances
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                {issueTitles.join(', ')} — {summary.expenseIssues[0]?.message} Edit {issueTitles.length === 1 ? 'it' : 'them'} in Expenses to include {issueTitles.length === 1 ? 'it' : 'them'}.
              </p>
            </div>
          </div>
        )}

        {settlementIssues.length > 0 && (
          <div role="alert" data-testid="balances-settlement-issues" className="flex gap-3 rounded-2xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {settlementIssues.length === 1 ? 'One payment record is' : `${settlementIssues.length} payment records are`} excluded from these balances
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                {settlementIssues[0]?.message} Review the recorded payments before generating another settlement plan.
              </p>
            </div>
          </div>
        )}

        <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
          <p className="eyebrow text-coral-ink">Running totals</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Balances</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            What each person paid against their share of {formatMinorAmount(summary.totalSpentMinor, currency)}.
          </p>

          <ul className="mt-6 divide-y divide-border">
            {summary.balances.map((balance) => {
              const direction = balanceDirection(balance.netMinor)
              const copy = DIRECTION_COPY[direction]
              return (
                <li key={balance.memberId} data-testid={`balance-row-${balance.memberId}`} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
                  <MemberAvatar name={nameOf(balance.memberId)} className="size-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{nameOf(balance.memberId)}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Paid {formatMinorAmount(balance.paidMinor, currency)} · Share {formatMinorAmount(balance.shareMinor, currency)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-xs font-medium ${copy.tone}`}>{copy.label}</p>
                    <p data-testid={`balance-net-${balance.memberId}`} className={`font-serif text-lg font-semibold tabular-nums ${copy.tone}`}>
                      {direction === 'settled' ? '—' : formatMinorAmount(Math.abs(balance.netMinor), currency)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow text-coral-ink">Fewest payments</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Settle up</h2>
            </div>
            {readOnly && readOnlyReason && (
              <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                {readOnlyReason}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {plan.length > 0
              ? `${plan.length} ${plan.length === 1 ? 'payment clears' : 'payments clear'} every balance. Mark each one once it has been paid.`
              : summary.reconciled
                ? 'Everyone is settled up. No payments are needed.'
                : 'Fix the flagged ledger entries to generate a reliable payment plan.'}
          </p>

          {error && <p role="alert" data-testid="settlement-error" className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          {statusMessage && <p role="status" data-testid="settlement-status" className="mt-4 rounded-lg bg-secondary/70 px-3 py-2 text-xs text-primary">{statusMessage}</p>}

          {plan.length > 0 ? (
            <ul className="mt-5 flex flex-col gap-3" data-testid="settlement-plan">
              {plan.map((transfer) => {
                const key = `${transfer.fromMemberId}-${transfer.toMemberId}`
                const isRecording = recordingKey === key
                return (
                  <li key={key} data-testid="settlement-plan-row" className="flex flex-col gap-3 rounded-2xl bg-secondary/45 p-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <MemberAvatar name={nameOf(transfer.fromMemberId)} className="size-9" />
                      <p className="min-w-0 text-sm leading-snug text-foreground">
                        <span className="font-semibold">{nameOf(transfer.fromMemberId)}</span> pays{' '}
                        <span className="font-semibold">{nameOf(transfer.toMemberId)}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <p className="font-serif text-lg font-semibold tabular-nums text-primary">{formatMinorAmount(transfer.amountMinor, currency)}</p>
                      {!readOnly && (
                        <Button
                          type="button"
                          size="lg"
                          disabled={busy}
                          data-testid="settlement-mark-paid-button"
                          onClick={() => void handleRecord(transfer)}
                        >
                          {isRecording ? (
                            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check data-icon="inline-start" aria-hidden="true" />
                          )}
                          {isRecording ? 'Recording…' : 'Mark as paid'}
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : summary.reconciled ? (
            <div data-testid="settlement-all-clear" className="mt-5 flex items-center gap-3 rounded-2xl bg-secondary/45 p-4 text-sm text-primary">
              <HandCoins className="size-5 shrink-0" aria-hidden="true" />
              All square. Nobody owes anybody.
            </div>
          ) : (
            <div data-testid="settlement-blocked" className="mt-5 flex items-center gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
              <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
              Payment plan unavailable. Resolve the flagged entries above to view updated settlements.
            </div>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-4">
        <div className="rounded-[1.5rem] border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-primary">
            <History className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">Payments recorded</p>
          </div>
          {history.length > 0 ? (
            <ul className="mt-4 space-y-3" data-testid="settlement-history">
              {history.map((settlement) => {
                const voided = settlement.status === 'voided'
                const canVoid = !voided && canVoidSettlement(settlement)
                const isVoiding = voidingId === settlement.id
                return (
                  <li key={settlement.id} data-testid="settlement-history-row" className="flex items-start gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
                    <div className={`min-w-0 flex-1 text-sm ${voided ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                      <p className="leading-snug">
                        {nameOf(settlement.fromMemberId)} paid {nameOf(settlement.toMemberId)}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums">{formatMinorAmount(settlement.amountMinor, settlement.currency)} · {settlement.date}</p>
                    </div>
                    {voided ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">Undone</span>
                    ) : canVoid ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        data-testid="settlement-undo-button"
                        onClick={() => void handleVoid(settlement)}
                      >
                        {isVoiding ? (
                          <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Undo2 data-icon="inline-start" aria-hidden="true" />
                        )}
                        {isVoiding ? 'Undoing…' : 'Undo'}
                      </Button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">No payments have been marked as paid yet.</p>
          )}
        </div>

        <div className="rounded-[1.5rem] bg-secondary/55 p-5">
          <p className="font-serif text-xl font-semibold text-primary">TripSplit never moves money.</p>
          <p className="mt-2 text-sm leading-relaxed text-secondary-foreground">
            Pay each other however you like, then mark the payment here so the balances stay true for everyone.
          </p>
        </div>
      </aside>
    </div>
  )
}
