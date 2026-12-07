'use client'

import { CalendarDays, Coins, Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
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

export function ExpensesTab({
  expenses,
  members,
  currency,
  readOnly = false,
  onSaveExpenses,
}: {
  expenses: TripExpense[]
  members: TripWorkspaceMember[]
  currency: string
  readOnly?: boolean
  onSaveExpenses: (expenses: TripExpense[]) => void
}) {
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('food')
  const [paidByMemberId, setPaidByMemberId] = useState(members[0]?.id ?? '')
  const [date, setDate] = useState(todayKey)
  const [splitType, setSplitType] = useState<SplitType>('equal')
  const [participantIds, setParticipantIds] = useState<string[]>(members.map((member) => member.id))
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const selectedMemberIds = participantIds.filter((id) => members.some((member) => member.id === id))
  const parsedAmount = parseAmountToMinor(amount, currency)
  const equalShares = useMemo(
    () => parsedAmount === null ? [] : splitAmountEqually(parsedAmount, selectedMemberIds),
    [parsedAmount, selectedMemberIds.join('|')],
  )
  const totalRecorded = expenses.reduce((total, expense) => total + expense.amountMinor, 0)
  const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  function resetForm() {
    setEditingId(null)
    setTitle('')
    setAmount('')
    setCategory('food')
    setPaidByMemberId(members[0]?.id ?? '')
    setDate(todayKey())
    setSplitType('equal')
    setParticipantIds(members.map((member) => member.id))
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
    setTitle(expense.title)
    setAmount(formatMinorAmountForInput(expense.amountMinor, currency))
    setCategory(expense.category)
    setPaidByMemberId(expense.paidByMemberId)
    setDate(expense.date)
    setSplitType(expense.splitType)
    setParticipantIds(expense.splits.map((split) => split.memberId))
    setExactAmounts(Object.fromEntries(expense.splits.map((split) => [
      split.memberId,
      formatMinorAmountForInput(split.amountMinor, currency),
    ])))
    setNotes(expense.notes ?? '')
    setError('')
    setEditorOpen(true)
  }

  function toggleParticipant(memberId: string, checked: boolean) {
    setParticipantIds((current) => checked
      ? [...current, memberId]
      : current.filter((id) => id !== memberId))
  }

  function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
    if (!paidByMemberId || !members.some((member) => member.id === paidByMemberId)) {
      setError('Choose who paid for this expense.')
      return
    }
    if (!isIsoDate(date)) {
      setError('Choose the date of this expense.')
      return
    }
    if (selectedMemberIds.length === 0) {
      setError('Select at least one person to split this expense with.')
      return
    }

    const splits = splitType === 'equal'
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
      id: existing?.id ?? `expense-${Date.now().toString(36)}`,
      title: normalizedTitle,
      amountMinor,
      currency,
      category,
      paidByMemberId,
      date,
      splitType,
      splits,
      notes: notes.trim() || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    onSaveExpenses(existing
      ? expenses.map((expense) => expense.id === existing.id ? nextExpense : expense)
      : [nextExpense, ...expenses])
    setEditorOpen(false)
    resetForm()
  }

  function deleteExpense(expenseId: string) {
    onSaveExpenses(expenses.filter((expense) => expense.id !== expenseId))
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
            <span data-testid="expenses-locked-badge" className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">Trip closed · expenses locked</span>
          ) : (
            <Button data-testid="add-expense-button" onClick={openNewExpense}>
              <Plus data-icon="inline-start" aria-hidden="true" /> Add expense
            </Button>
          )}
        </div>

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
              return (
                <li key={expense.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                    <Receipt className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">{expense.title}</p>
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-medium text-muted-foreground">{categoryLabel(expense.category)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Paid by {payer?.name ?? 'Unknown member'} · split {expense.splitType === 'equal' ? 'equally' : 'by exact amounts'} · {participantNames.length} people · {expense.date}
                    </p>
                    {expense.notes && <p className="mt-1 text-xs text-muted-foreground">{expense.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <p className="font-semibold tabular-nums text-foreground">{formatMinorAmount(expense.amountMinor, expense.currency)}</p>
                    {!readOnly && <div className="flex gap-1">
                      <Button type="button" size="icon-sm" variant="ghost" onClick={() => openEditExpense(expense)} aria-label={`Edit ${expense.title}`}>
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button type="button" size="icon-sm" variant="ghost" onClick={() => deleteExpense(expense.id)} aria-label={`Delete ${expense.title}`}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>}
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
        </div>
        <div className="rounded-[1.5rem] border border-dashed border-primary/25 bg-secondary/35 p-5">
          <p className="font-serif text-xl font-semibold text-primary">Demo mode</p>
          <p className="mt-2 text-sm leading-relaxed text-secondary-foreground">
            Expenses are saved only in this browser. Balances and the settlement plan update as you add them; live group sync comes later.
          </p>
        </div>
      </aside>

      <Dialog open={editorOpen} onOpenChange={(open) => {
        setEditorOpen(open)
        if (!open) resetForm()
      }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit expense' : 'Add an expense'}</DialogTitle>
            <DialogDescription>
              Add the cost and choose how it should be shared with your planned travellers.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveExpense} className="space-y-4">
            <div>
              <label className={labelClass} htmlFor="expense-title">What was it for?</label>
              <Input id="expense-title" className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Villa booking" autoFocus />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="expense-amount">Amount ({currency})</label>
                <Input id="expense-amount" type="number" min="0" step={10 ** -currencyFractionDigits(currency)} className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-date">Date</label>
                <Input id="expense-date" type="date" className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="expense-category">Category</label>
                <select id="expense-category" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategory)}>
                  {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="expense-payer">Paid by</label>
                <select id="expense-payer" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={paidByMemberId} onChange={(event) => setPaidByMemberId(event.target.value)}>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="expense-split-type">Split method</label>
              <select id="expense-split-type" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm" value={splitType} onChange={(event) => setSplitType(event.target.value as SplitType)}>
                <option value="equal">Split equally</option>
                <option value="exact">Enter exact shares</option>
              </select>
            </div>

            <div className="rounded-xl border border-border p-3">
              <p className="text-xs font-semibold text-foreground">Split with</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {members.map((member) => {
                  const checked = selectedMemberIds.includes(member.id)
                  return (
                    <label key={member.id} className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                      <input type="checkbox" checked={checked} onChange={(event) => toggleParticipant(member.id, event.target.checked)} className="size-4 accent-primary" />
                      <span className="min-w-0 flex-1 truncate">{member.name}</span>
                    </label>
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
                  <p className="text-xs font-medium text-muted-foreground">Enter each person's share in {currency}</p>
                  {selectedMemberIds.map((memberId) => (
                    <div key={memberId} className="flex items-center justify-between gap-3">
                      <label htmlFor={`exact-${memberId}`} className="min-w-0 truncate text-sm">{members.find((member) => member.id === memberId)?.name}</label>
                      <Input id={`exact-${memberId}`} type="number" min="0" step={10 ** -currencyFractionDigits(currency)} className="h-9 w-32 rounded-lg text-right text-sm" value={exactAmounts[memberId] ?? ''} onChange={(event) => setExactAmounts((current) => ({ ...current, [memberId]: event.target.value }))} placeholder="0.00" />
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
              <textarea id="expense-notes" className="min-h-16 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add a note for the group" />
            </div>

            {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => {
                setEditorOpen(false)
                resetForm()
              }}>Cancel</Button>
              <Button type="submit">{editingId ? 'Save changes' : 'Save expense'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
