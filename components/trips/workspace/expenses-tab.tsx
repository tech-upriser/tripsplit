'use client'

import { CalendarDays, Coins, LoaderCircle, Pencil, Plus, Receipt, ShieldAlert, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isIsoDate } from '@/lib/trips/balances'
import {
  currencyFractionDigits,
  exactSplitsMatchTotal,
  formatMinorAmount,
  formatMinorAmountForInput,
  parseAmountToMinor,
  parseAmountToMinorAllowZero,
  splitAmountEqually,
} from '@/lib/trips/expenses'
import { getEligibleExpenseMemberIds, isMemberEligibleForExpense } from '@/lib/trips/membership'
import type { TripExpense } from '@/lib/types/expense'
import type { ExpenseCategory, SplitType, TripWorkspaceMember } from '@/lib/types/trip'

const inputClass = 'h-10 rounded-xl border-border bg-background text-sm'
const labelClass = 'mb-1.5 block text-xs font-medium text-muted-foreground'

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'stay', label: 'Stay & accommodation' },
  { value: 'food', label: 'Food & drinks' },
  { value: 'transport', label: 'Transport' },
  { value: 'activities', label: 'Activities' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
]

function categoryLabel(category: ExpenseCategory) {
  return CATEGORIES.find((item) => item.value === category)?.label ?? 'Other'
}

function todayKey() {
  const date = new Date()
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function amountInputStep(currency: string) {
  const digits = currencyFractionDigits(currency)
  return digits === 0 ? '1' : (10 ** -digits).toFixed(digits)
}

function localTimeKey(value = new Date()): string {
  return value.getHours().toString().padStart(2, '0') + ':' + value.getMinutes().toString().padStart(2, '0')
}

function computeIncurredAtIso(
  date: string,
  time: string,
  existingIncurredAt?: string,
  originalDate?: string,
  originalTime?: string,
): string {
  if (
    existingIncurredAt &&
    date === originalDate &&
    time === originalTime &&
    Number.isFinite(Date.parse(existingIncurredAt))
  ) {
    return existingIncurredAt
  }
  const localDateTime = new Date(date + 'T' + time + ':00')
  return Number.isFinite(localDateTime.getTime()) ? localDateTime.toISOString() : ''
}

export function ExpensesTab({
  expenses,
  members,
  currency,
  readOnly = false,
  readOnlyReason,
  currentUserId,
  isAdmin = false,
  enforceMembershipEligibility = false,
  onSaveExpenses,
  onSaveExpense,
  onDeleteExpense,
}: {
  expenses: TripExpense[]
  members: TripWorkspaceMember[]
  currency: string
  readOnly?: boolean
  readOnlyReason?: string
  currentUserId?: string
  isAdmin?: boolean
  enforceMembershipEligibility?: boolean
  onSaveExpenses?: (expenses: TripExpense[]) => void
  onSaveExpense?: (expense: TripExpense, expectedUpdatedAt?: string) => Promise<void>
  onDeleteExpense?: (expenseId: string) => Promise<void>
}) {
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingVersion, setEditingVersion] = useState<string | undefined>(undefined)
  const [editingIncurredAt, setEditingIncurredAt] = useState<string | undefined>(undefined)
  const [editingOriginalDate, setEditingOriginalDate] = useState<string | undefined>(undefined)
  const [editingOriginalTime, setEditingOriginalTime] = useState<string | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('food')
  const [paidByMemberId, setPaidByMemberId] = useState(currentUserId ?? members[0]?.id ?? '')
  const [date, setDate] = useState(todayKey)
  const [time, setTime] = useState(localTimeKey)
  const [splitType, setSplitType] = useState<SplitType>('equal')
  const [participantIds, setParticipantIds] = useState<string[]>(() =>
    members.filter((member) => member.status !== 'pending-invite').map((member) => member.id),
  )
  const [overrideMemberIds, setOverrideMemberIds] = useState<string[]>([])
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<TripExpense | null>(null)
  const [deleting, setDeleting] = useState(false)

  const step = useMemo(() => amountInputStep(currency), [currency])
  const incurredAtPreview = useMemo(
    () =>
      isIsoDate(date)
        ? computeIncurredAtIso(date, time, editingIncurredAt, editingOriginalDate, editingOriginalTime) || new Date().toISOString()
        : new Date().toISOString(),
    [date, time, editingIncurredAt, editingOriginalDate, editingOriginalTime],
  )

  const selectableMembers = useMemo(
    () => (enforceMembershipEligibility ? members.filter((member) => member.status !== 'pending-invite') : members),
    [members, enforceMembershipEligibility],
  )

  const eligibleSet = useMemo(() => {
    if (!enforceMembershipEligibility) {
      return new Set(selectableMembers.map((member) => member.id))
    }
    return new Set(getEligibleExpenseMemberIds(selectableMembers, incurredAtPreview, overrideMemberIds))
  }, [enforceMembershipEligibility, selectableMembers, incurredAtPreview, overrideMemberIds])

  const selectedMemberIds = participantIds.filter((id) => selectableMembers.some((member) => member.id === id))
  const parsedAmount = parseAmountToMinor(amount, currency)
  const equalShares = useMemo(
    () => (parsedAmount === null ? [] : splitAmountEqually(parsedAmount, selectedMemberIds)),
    [parsedAmount, selectedMemberIds.join('|')],
  )
  const totalRecorded = expenses.reduce((total, expense) => total + expense.amountMinor, 0)
  const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  function canMutateExpense(expense: TripExpense) {
    if (readOnly) return false
    if (!currentUserId) return true
    return isAdmin || expense.createdBy === currentUserId
  }

  function resetForm() {
    const today = todayKey()
    const defaultPayer =
      (currentUserId && selectableMembers.some((m) => m.id === currentUserId) ? currentUserId : undefined) ??
      selectableMembers.find((m) => m.status === 'joined')?.id ??
      selectableMembers[0]?.id ??
      ''
    const defaultParticipants = enforceMembershipEligibility
      ? getEligibleExpenseMemberIds(selectableMembers, new Date().toISOString())
      : selectableMembers.map((member) => member.id)

    setEditingId(null)
    setEditingVersion(undefined)
    setEditingIncurredAt(undefined)
    setEditingOriginalDate(undefined)
    setEditingOriginalTime(undefined)
    setTitle('')
    setAmount('')
    setCategory('food')
    setPaidByMemberId(defaultPayer)
    setDate(today)
    setTime(localTimeKey())
    setSplitType('equal')
    setParticipantIds(defaultParticipants)
    setOverrideMemberIds([])
    setExactAmounts({})
    setNotes('')
    setError('')
  }

  function openNewExpense() {
    resetForm()
    setEditorOpen(true)
  }

  function openEditExpense(expense: TripExpense) {
    setEditingId(expense.id)
    setEditingVersion(expense.updatedAt)
    setEditingIncurredAt(expense.incurredAt)
    const originalTime = expense.incurredAt ? localTimeKey(new Date(expense.incurredAt)) : '12:00'
    setEditingOriginalDate(expense.date)
    setEditingOriginalTime(originalTime)
    setTime(originalTime)
    setTitle(expense.title)
    setAmount(formatMinorAmountForInput(expense.amountMinor, currency))
    setCategory(expense.category)
    setPaidByMemberId(expense.paidByMemberId)
    setDate(expense.date)
    setSplitType(expense.splitType)
    setParticipantIds(expense.splits.map((split) => split.memberId))
    setOverrideMemberIds(expense.includedMemberIdsOverride ?? [])
    setExactAmounts(
      Object.fromEntries(
        expense.splits.map((split) => [
          split.memberId,
          formatMinorAmountForInput(split.amountMinor, currency),
        ]),
      ),
    )
    setNotes(expense.notes ?? '')
    setError('')
    setEditorOpen(true)
  }

  function toggleParticipant(memberId: string, checked: boolean) {
    setParticipantIds((current) =>
      checked
        ? current.includes(memberId)
          ? current
          : [...current, memberId]
        : current.filter((id) => id !== memberId),
    )
    if (!checked) {
      setOverrideMemberIds((current) => current.filter((id) => id !== memberId))
    }
  }

  function toggleAdminOverride(memberId: string, checked: boolean) {
    if (!isAdmin) return
    setOverrideMemberIds((current) =>
      checked
        ? current.includes(memberId)
          ? current
          : [...current, memberId]
        : current.filter((id) => id !== memberId),
    )
    if (checked) {
      setParticipantIds((current) => (current.includes(memberId) ? current : [...current, memberId]))
    } else {
      setParticipantIds((current) => current.filter((id) => id !== memberId))
    }
  }

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || readOnly) return

    const normalizedTitle = title.trim()
    const amountMinor = parseAmountToMinor(amount, currency)

    if (!normalizedTitle) {
      setError('Add a short description for this expense.')
      return
    }
    if (amountMinor === null) {
      setError(`Enter a valid amount greater than zero in ${currency}.`)
      return
    }
    if (!paidByMemberId || !selectableMembers.some((member) => member.id === paidByMemberId)) {
      setError('Choose who paid for this expense.')
      return
    }
    if (!isIsoDate(date)) {
      setError('Choose a valid calendar date for this expense.')
      return
    }
    if (selectedMemberIds.length === 0) {
      setError('Select at least one person to split this expense with.')
      return
    }

    const incurredAt = computeIncurredAtIso(date, time, editingIncurredAt, editingOriginalDate, editingOriginalTime)
    if (!incurredAt) {
      setError('Choose a valid time for this expense.')
      return
    }
    const activeOverrides = overrideMemberIds.filter((id) => selectedMemberIds.includes(id))

    if (enforceMembershipEligibility) {
      const eligible = new Set(getEligibleExpenseMemberIds(selectableMembers, incurredAt, activeOverrides))
      const ineligibleNames = selectedMemberIds
        .filter((id) => !eligible.has(id))
        .map((id) => selectableMembers.find((member) => member.id === id)?.name ?? 'A traveller')
      if (ineligibleNames.length > 0) {
        setError(
          isAdmin
            ? `${ineligibleNames.join(', ')} did not participate on this date. Enable an Admin override or uncheck them.`
            : `${ineligibleNames.join(', ')} did not participate on this date. Only the Trip Admin can override fixed expenses.`,
        )
        return
      }
    }

    const splits =
      splitType === 'equal'
        ? splitAmountEqually(amountMinor, selectedMemberIds)
        : selectedMemberIds.map((memberId) => ({
            memberId,
            amountMinor: parseAmountToMinorAllowZero(exactAmounts[memberId] ?? '', currency) ?? -1,
          }))

    if (splitType === 'exact' && !exactSplitsMatchTotal(amountMinor, splits)) {
      setError('Exact shares must be valid and add up to the full expense amount.')
      return
    }

    const now = new Date().toISOString()
    const existing = editingId ? expenses.find((expense) => expense.id === editingId) : undefined
    const nextExpense: TripExpense = {
      id: existing?.id ?? `expense-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: normalizedTitle,
      amountMinor,
      currency,
      category,
      paidByMemberId,
      date,
      incurredAt,
      includedMemberIdsOverride: activeOverrides,
      splitType,
      splits,
      notes: notes.trim() || undefined,
      createdBy: existing?.createdBy ?? currentUserId,
      updatedBy: currentUserId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    setSaving(true)
    setError('')
    setActionError('')
    try {
      if (onSaveExpense) {
        await onSaveExpense(nextExpense, editingId ? editingVersion : undefined)
      } else if (onSaveExpenses) {
        onSaveExpenses(
          existing
            ? expenses.map((expense) => (expense.id === existing.id ? nextExpense : expense))
            : [nextExpense, ...expenses],
        )
      }
      setEditorOpen(false)
      resetForm()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'This expense could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDeleteExpense() {
    if (!pendingDelete || deleting || readOnly) return
    setDeleting(true)
    setActionError('')
    try {
      if (onDeleteExpense) {
        await onDeleteExpense(pendingDelete.id)
      } else if (onSaveExpenses) {
        onSaveExpenses(expenses.filter((expense) => expense.id !== pendingDelete.id))
      }
      setPendingDelete(null)
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : 'This expense could not be deleted.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow text-coral-ink">Shared spending</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-primary sm:text-3xl">Expenses</h2>
            <p className="mt-1 text-sm text-muted-foreground">Keep a clear record of what the group spends.</p>
          </div>
          {readOnly ? (
            <span data-testid="expenses-locked-badge" className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {readOnlyReason ?? 'Trip closed · expenses locked'}
            </span>
          ) : (
            <Button data-testid="add-expense-button" onClick={openNewExpense}>
              <Plus data-icon="inline-start" aria-hidden="true" /> Add expense
            </Button>
          )}
        </div>

        {actionError && (
          <p role="alert" className="mt-4 rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
            {actionError}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary/50 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-card text-primary">
              <Coins className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Total recorded spending</p>
              <p className="font-serif text-2xl font-semibold text-primary">{formatMinorAmount(totalRecorded, currency)}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} · {currency}</p>
        </div>

        {sortedExpenses.length > 0 ? (
          <ul className="mt-5 divide-y divide-border">
            {sortedExpenses.map((expense) => {
              const payer = members.find((member) => member.id === expense.paidByMemberId)
              const participantNames = expense.splits
                .map((split) => members.find((member) => member.id === split.memberId)?.name)
                .filter((name): name is string => Boolean(name))
              const editable = canMutateExpense(expense)
              const hasAdminOverride = (expense.includedMemberIdsOverride?.length ?? 0) > 0
              return (
                <li key={expense.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                    <Receipt className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">{expense.title}</p>
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-medium text-muted-foreground">{categoryLabel(expense.category)}</span>
                      {hasAdminOverride && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-primary">
                          <ShieldAlert className="size-3" aria-hidden="true" /> Fixed override
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Paid by {payer?.name ?? 'Former member'} · split {expense.splitType === 'equal' ? 'equally' : 'by exact amounts'} · {participantNames.length} {participantNames.length === 1 ? 'person' : 'people'} · {expense.date}
                    </p>
                    {expense.notes && <p className="mt-1 text-xs text-muted-foreground">{expense.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <p className="font-semibold tabular-nums text-foreground">{formatMinorAmount(expense.amountMinor, expense.currency)}</p>
                    {editable && (
                      <div className="flex gap-1">
                        <Button type="button" size="icon-sm" variant="ghost" onClick={() => openEditExpense(expense)} aria-label={`Edit ${expense.title}`}>
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button type="button" size="icon-sm" variant="ghost" onClick={() => setPendingDelete(expense)} aria-label={`Delete ${expense.title}`}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-border px-5 py-10 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
              <Receipt className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-serif text-xl font-semibold text-primary">No expenses yet</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Add the first shared cost when you book a stay, travel between stops or enjoy a meal together.
            </p>
            {!readOnly && <Button className="mt-4" data-testid="add-first-expense-button" onClick={openNewExpense}>Add your first expense</Button>}
          </div>
        )}
      </section>

      <aside className="flex flex-col gap-4">
        <div className="rounded-[1.5rem] border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-primary">
            <CalendarDays className="size-4" aria-hidden="true" />
            <p className="text-sm font-semibold">A clear expense log</p>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Record who paid, what the cost was for and how the group wants to split it. You can use equal or exact shares.
          </p>
          {enforceMembershipEligibility && (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Travellers who join late or leave early are only eligible for expenses within their active trip dates unless the Trip Admin adds a fixed-expense override.
            </p>
          )}
        </div>
        <div className="rounded-[1.5rem] bg-secondary/45 p-5">
          <p className="font-serif text-xl font-semibold text-primary">Always in balance</p>
          <p className="mt-2 text-sm leading-relaxed text-secondary-foreground">
            Balances and simplified settlements recalculate automatically whenever an expense is added, edited or removed.
          </p>
        </div>
      </aside>

      <Dialog
        open={editorOpen}
        onOpenChange={(open) => {
          if (saving) return
          setEditorOpen(open)
          if (!open) resetForm()
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit expense' : 'Add an expense'}</DialogTitle>
            <DialogDescription>
              Add the cost and choose how it should be shared with your group.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveExpense} className="space-y-4">
            <div>
              <label className={labelClass} htmlFor="expense-title">What was it for?</label>
              <Input id="expense-title" className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Villa booking" autoFocus disabled={saving} />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className={labelClass} htmlFor="expense-amount">Amount ({currency})</label>
                <Input id="expense-amount" type="number" min="0" step={step} className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" disabled={saving} />
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-date">Date</label>
                <Input id="expense-date" type="date" className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} disabled={saving} />
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-time">Time incurred</label>
                <Input id="expense-time" type="time" className={inputClass} value={time} onChange={(event) => setTime(event.target.value)} disabled={saving} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="expense-category">Category</label>
                <select id="expense-category" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategory)} disabled={saving}>
                  {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-payer">Paid by</label>
                <select id="expense-payer" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={paidByMemberId} onChange={(event) => setPaidByMemberId(event.target.value)} disabled={saving}>
                  {selectableMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}{member.status === 'left' ? ' (Former)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="expense-split-type">Split method</label>
              <select id="expense-split-type" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={splitType} onChange={(event) => setSplitType(event.target.value as SplitType)} disabled={saving}>
                <option value="equal">Split equally</option>
                <option value="exact">Enter exact shares</option>
              </select>
            </div>

            <div className="rounded-xl border border-border p-3">
              <p className="text-xs font-semibold text-foreground">Split with</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {selectableMembers.map((member) => {
                  const naturallyEligible = !enforceMembershipEligibility || isMemberEligibleForExpense(member, incurredAtPreview, false)
                  const isOverridden = overrideMemberIds.includes(member.id)
                  const canSelect = naturallyEligible || isOverridden
                  const checked = selectedMemberIds.includes(member.id)
                  return (
                    <div key={member.id} className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-2">
                      <label className="flex min-w-0 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={saving || (!canSelect && !checked)}
                          onChange={(event) => toggleParticipant(member.id, event.target.checked)}
                          className="size-4 accent-primary disabled:opacity-40"
                        />
                        <span className={`min-w-0 flex-1 truncate ${!canSelect ? 'text-muted-foreground' : ''}`}>
                          {member.name}
                          {member.status === 'left' ? ' (Former)' : ''}
                        </span>
                      </label>
                      {!naturallyEligible && enforceMembershipEligibility && (
                        <div className="flex items-center justify-between gap-2 pl-6 text-[11px] text-muted-foreground">
                          <span>Outside trip dates</span>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => toggleAdminOverride(member.id, !isOverridden)}
                              className="font-semibold text-primary underline-offset-2 hover:underline"
                            >
                              {isOverridden ? 'Remove override' : 'Include (Admin)'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {splitType === 'equal' && parsedAmount !== null && selectedMemberIds.length > 0 && (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Estimated share per person</p>
                  <div className="flex flex-wrap gap-2">
                    {equalShares.map((share) => (
                      <span key={share.memberId} className="rounded-full bg-secondary px-3 py-1.5 text-xs text-primary">
                        {members.find((member) => member.id === share.memberId)?.name}: {formatMinorAmount(share.amountMinor, currency)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {splitType === 'exact' && selectedMemberIds.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-medium text-muted-foreground">Enter each person&apos;s share in {currency}</p>
                  {selectedMemberIds.map((memberId) => (
                    <div key={memberId} className="flex items-center justify-between gap-3">
                      <label htmlFor={`exact-${memberId}`} className="min-w-0 truncate text-sm">{members.find((member) => member.id === memberId)?.name}</label>
                      <Input id={`exact-${memberId}`} type="number" min="0" step={step} className="h-9 w-32 rounded-lg text-right text-sm" value={exactAmounts[memberId] ?? ''} onChange={(event) => setExactAmounts((current) => ({ ...current, [memberId]: event.target.value }))} placeholder="0.00" disabled={saving} />
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground">
                    Shares entered: {formatMinorAmount(selectedMemberIds.reduce((sum, id) => sum + (parseAmountToMinorAllowZero(exactAmounts[id] ?? '', currency) ?? 0), 0), currency)}
                    {parsedAmount !== null ? ` of ${formatMinorAmount(parsedAmount, currency)}` : ''}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="expense-notes">Notes (optional)</label>
              <textarea id="expense-notes" className="min-h-16 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add a note for the group" disabled={saving} />
            </div>

            {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setEditorOpen(false)
                  resetForm()
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Save expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pendingDelete)} onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this expense?</DialogTitle>
            <DialogDescription>
              {pendingDelete
                ? `Remove "${pendingDelete.title}" (${formatMinorAmount(pendingDelete.amountMinor, pendingDelete.currency)}) from the trip ledger? Group balances will recalculate immediately.`
                : 'Remove this expense from the trip ledger?'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>
              Keep expense
            </Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={confirmDeleteExpense}>
              {deleting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              {deleting ? 'Deleting…' : 'Delete expense'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
