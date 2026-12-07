# TripSplit Expense, Balance, Settlement & Report Engine Audit

This audit documents genuine bugs and edge-case defects identified while implementing the automated test suite for TripSplit's financial calculation modules (`lib/trips/expenses.ts`, `lib/trips/balances.ts`, `lib/trips/settlements.ts`, `lib/trips/report.ts`) and reviewing their workspace consumers (`components/trips/workspace/expenses-tab.tsx`, `components/trips/workspace/balances-tab.tsx`).

Resolution work has now been applied to the production calculation modules and user-facing consumers. The regression tests below describe the expected fixed behaviour; run `pnpm test` locally to verify the merged implementation.

---

## Confirmed Engine Bugs (Covered by Failing Regression Tests)

### BUG-1: `exactSplitsMatchTotal` accepts unsafe integer totals and overflowing split sums
- **Severity:** High
- **Location:** `lib/trips/expenses.ts:63-71`
- **Regression test:** `tests/expenses.test.ts` — `BUG-1 REGRESSION: rejects unsafe integer amountMinor and overflowing split sums`
- **Root cause:**
  `exactSplitsMatchTotal(amountMinor, splits)` checks `Number.isSafeInteger(split.amountMinor)` for each individual split, but never verifies `Number.isSafeInteger(amountMinor)` or that the running sum inside `sumExpenseSplits(splits)` stays within `Number.MAX_SAFE_INTEGER`.
- **Reproduction:**
  ```ts
  exactSplitsMatchTotal(Number.MAX_SAFE_INTEGER + 1, [
    { memberId: 'aman', amountMinor: Number.MAX_SAFE_INTEGER },
    { memberId: 'riya', amountMinor: 2 },
  ])
  // Returns true even though 9007199254740991 + 2 === 9007199254740993 !== 9007199254740992
  // because IEEE-754 double precision rounds 9007199254740993 down to 9007199254740992.
  ```
- **Recommended fix:**
  Require `Number.isSafeInteger(amountMinor) && amountMinor >= 0`, check `Number.isSafeInteger(runningTotal)` at each addition step (or accumulate with `BigInt`), and reject duplicate or blank `memberId`s.

---

### BUG-2: `splitAmountEqually` accepts blank and duplicate participant IDs
- **Severity:** Medium
- **Location:** `lib/trips/expenses.ts:51-61`
- **Regression tests:** `tests/expenses.test.ts` — `BUG-2 REGRESSION: rejects blank or whitespace-only participant IDs` and `BUG-2 REGRESSION: rejects duplicate participant IDs`
- **Root cause:**
  `splitAmountEqually` only validates `memberIds.length === 0`. Passing `['aman', '']`, `['   ']`, or `['aman', 'aman']` produces split records containing blank or duplicate `memberId` entries that are immediately rejected downstream by `validateExpense` (`missing-participant` / `duplicate-participant`).
- **Reproduction:**
  ```ts
  splitAmountEqually(1000, ['aman', ''])     // [{ memberId: 'aman', amountMinor: 500 }, { memberId: '', amountMinor: 500 }]
  splitAmountEqually(1000, ['aman', 'aman']) // [{ memberId: 'aman', amountMinor: 500 }, { memberId: 'aman', amountMinor: 500 }]
  ```
- **Recommended fix:**
  Return `[]` if any `memberId` is empty/whitespace-only (`!id.trim()`) or if `new Set(memberIds).size !== memberIds.length`.

---

### BUG-3: `simplifyDebts` suffers order-dependent intermediate overflow during zero-sum validation
- **Severity:** Medium
- **Location:** `lib/trips/settlements.ts:28-37`
- **Regression test:** `tests/settlements.test.ts` — `BUG-3 REGRESSION: handles valid safe-integer zero-sum balances regardless of array order without intermediate overflow`
- **Root cause:**
  `simplifyDebts` validates that balances sum to zero using a running IEEE-754 `number` (`sum += balance.netMinor`) and throws `RangeError` if any intermediate prefix sum exceeds `Number.MAX_SAFE_INTEGER`. Valid inputs where every balance and every resulting transfer is a safe integer succeed or throw depending solely on input array order.
- **Reproduction:**
  ```ts
  // Succeeds (2 transfers of 6e15):
  simplifyDebts([
    { memberId: 'c1', netMinor: 6_000_000_000_000_000 },
    { memberId: 'd1', netMinor: -6_000_000_000_000_000 },
    { memberId: 'c2', netMinor: 6_000_000_000_000_000 },
    { memberId: 'd2', netMinor: -6_000_000_000_000_000 },
  ], 'INR')

  // Throws RangeError('Combined balances are too large to calculate safely.'):
  simplifyDebts([
    { memberId: 'c1', netMinor: 6_000_000_000_000_000 },
    { memberId: 'c2', netMinor: 6_000_000_000_000_000 },
    { memberId: 'd1', netMinor: -6_000_000_000_000_000 },
    { memberId: 'd2', netMinor: -6_000_000_000_000_000 },
  ], 'INR')
  ```
- **Recommended fix:**
  Accumulate the zero-sum check with `BigInt` (`let sum = 0n; sum += BigInt(balance.netMinor)`) while still validating `Number.isSafeInteger(balance.netMinor)` for each entry.

---

### BUG-4: `computeTripBalances` does not detect duplicate settlement IDs
- **Severity:** Medium
- **Location:** `lib/trips/balances.ts:226-239`
- **Regression test:** `tests/balances.test.ts` — `BUG-4 REGRESSION: flags duplicate settlement IDs instead of double-counting them`
- **Root cause:**
  Although `recordSuggestedSettlement` rejects duplicate settlement IDs at write time, `computeTripBalances` does not track previously seen `settlement.id` values when aggregating `ledger.settlements`. If a persisted or synced ledger contains two recorded settlements with the same `id`, both are applied to balances, over-crediting the sender, over-debiting the recipient, double-counting `totalSettledMinor`, and still reporting `reconciled: true`.
- **Recommended fix:**
  Track `seenSettlementIds = new Set<string>()` in `computeTripBalances`, add a `'duplicate-settlement'` issue code (or exclude duplicates into `settlementIssues`), and prevent double-counting. Consider applying the same duplicate-ID guard to `ledger.expenses`.

---

## Additional Observations (Non-Blocking / UI-Layer Findings)

1. **Lenient comma stripping in `parseAmountToMinorAllowZero` (`lib/trips/expenses.ts:15`):**
   `value.trim().replace(/,/g, '')` strips all commas unconditionally without checking grouping, allowing malformed strings like `",100"` or `"1,,000"` to parse as valid numbers (`10000` / `100000`).
2. **Misleading "All square" empty state when ledger is unreconciled (`components/trips/workspace/balances-tab.tsx:160-165`):**
   When `plan.length === 0` because `summary.reconciled === false` (invalid expense or settlement present), the subtitle at line 130 correctly warns `"Fix the flagged ledger entries to generate a reliable payment plan."`, but the card body at line 163 still displays `"All square. Nobody owes anybody."`.
3. **Hardcoded decimal step in `ExpensesTab` (`components/trips/workspace/expenses-tab.tsx:314,378`):**
   Inputs use `step={currency === 'JPY' ? '1' : '0.01'}` instead of deriving step from `currencyFractionDigits(currency)` (`10 ** -digits`), which prevents entering valid fractional values for 3-decimal currencies (e.g. `KWD`, `BHD`) and allows decimals for other 0-decimal currencies (e.g. `KRW`).
4. **Incomplete date validation in `ExpensesTab` (`components/trips/workspace/expenses-tab.tsx:144`):**
   `saveExpense` checks only `/^\d{4}-\d{2}-\d{2}$/` rather than reusing `isIsoDate(date)` from `lib/trips/balances.ts`, allowing impossible calendar dates (e.g. `2026-02-30`) to pass form submission only to be excluded from balances later.


## Resolution status — 7 December 2026

The four confirmed calculation bugs have been fixed on `main`:

- **BUG-1 — Fixed:** exact split validation rejects unsafe totals and unsafe running sums. The exported split summation helper also throws instead of silently rounding an unsafe total.
- **BUG-2 — Fixed:** equal splits reject blank, whitespace-only and duplicate member IDs.
- **BUG-3 — Fixed:** `simplifyDebts` validates its zero-sum invariant using `BigInt`, while each individual balance and generated transfer remains a safe integer.
- **BUG-4 — Fixed:** balance aggregation reports `duplicate-settlement`, counts only the first occurrence, and marks the ledger unreconciled so a payment plan is not presented as trustworthy.

The additional audit observations have also been addressed:

- **Comma grouping:** amount parsing accepts valid Indian or international thousands grouping and rejects malformed grouping.
- **Unreconciled empty state:** an invalid ledger now displays “Payment plan unavailable” instead of “All square”.
- **Currency precision:** amount and exact-share fields derive their input step from the selected currency's fractional digits.
- **Date validation:** expense submission uses the real ISO calendar-date validator, rejecting impossible dates such as 30 February.

The expense, balance and settlement regression tests were extended to assert the corrected cases. The nullability errors previously reported in `live-trips-section.tsx` were also addressed by capturing the authenticated user after the null guard.

**Verification note:** changes have been reviewed against the regression tests and repository types, but no test/build command has been executed from the GitHub connector. Run `pnpm test`, `pnpm exec tsc --noEmit`, and `NODE_ENV=production pnpm build` in the local clone to obtain execution results.
