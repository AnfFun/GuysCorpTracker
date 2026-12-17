# Shared costs, payouts without fees Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Subscriptions and services count in everyone's share at once and go back to whoever paid automatically in the next payout; Other stays as it is; payouts no longer carry a G2G withdrawal fee.

**Architecture:**
- The model stays "G2G balance split by shares; a payout returns expenses, then splits the rest by shares".
- One migration adds the `services` kind and drops the payout fee columns. It also makes `save_payout` link waiting shared costs by itself.
- `money.ts` gains the shared-cost share. The dashboard, Income split, Operations and the payout dialog read from it.

**Tech Stack:** React 19, TypeScript, Vite, Vitest + Testing Library, Supabase (Postgres, plpgsql, RLS, pgTAP).

**Spec:** `docs/superpowers/specs/2026-12-17-shared-costs-design.md`

## Global Constraints

- Money is counted in whole cents; splits go through `sharesOf`.
- Shared kinds: `'sub'` (Subscription) and `'services'` (Services). Other-like kinds: `'other'` and the hidden old `'fee'`. `'inv'` no longer exists.
- A share below zero is shown as `€0.00`; only the display clamps, the maths stays exact.
- UI copy is English, in the site's existing style. New copy uses no gendered pronouns: write "whoever paid" or "their".
- Migration file: `supabase/migrations/20261217000002_shared_costs.sql`.
- Commit messages: one plain summary line in the repo's style, optional bullet body. No `Co-Authored-By` trailer. The spec and this plan go into the first commit.
- Never run `npx supabase db reset`, apply a migration to production, or push to `main` without Max's explicit OK in chat.

## Review Focus

- **Editing a payout:** it keeps the shared costs it already returned. Moving its date earlier unlinks shared costs dated after the new date. (Task 1, pgTAP)
- **Undo after deleting a payout:** it brings back the same returned expenses. `delete_payout` hands back only Other ids, and `save_payout` re-links the shared ones. (Task 1, pgTAP and integration)
- **Too many shared costs:** a payout smaller than the shared costs waiting is refused with a clear message, in the form and in the database. (Task 1 pgTAP, Task 3 dialog test)
- **Shared cost dated after the payout:** that payout doesn't return it, and the form doesn't list it. (Task 1 pgTAP, Task 3 dialog test)
- **Share below zero:** G2G holds less than the shared costs waiting, so the dashboard and Income split show `€0.00`, not a minus. (Task 2 tests)

---

### Task 1: Database, expense types, and removing the withdrawal fee

**Files:**
- Create: `supabase/migrations/20261217000002_shared_costs.sql`
- Modify:
  - `supabase/tests/payouts.test.sql`, `src/lib/types.ts`, `src/data/api.ts`, `src/lib/money.ts`;
  - `src/deals/ExpenseDialog.tsx`, `src/deals/PayoutDialog.tsx`, `src/deals/PayoutDetails.tsx`, `src/deals/Operations.tsx`, `src/dashboard/DashboardPage.tsx`;
  - every test file that builds a `Payout` with fee fields.
- Test: `supabase/tests/payouts.test.sql`, `src/deals/ExpenseDialog.test.tsx`, `src/lib/money.test.ts`, the component tests above, `src/data/api.int.test.ts`

**Interfaces:**
- Produces:
  - `type ExpenseKind = 'sub' | 'services' | 'other' | 'fee'`
  - `Payout` without `fee_pct` / `fee_fixed_eur`
  - `PayoutInput = { id?: string; date: string; amount_eur: number; note: string; expense_ids: string[] }`
  - `KIND = { sub: 'Subscription', services: 'Services', other: 'Other', fee: 'G2G payout fee' }`
  - SQL `save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_expense_ids uuid[]) returns uuid`
  - `payoutBreakdown(p, expenses, periods)` keeps its shape without `fee`, `received` or `rule`; `total` = parts + back.

- [ ] **Step 1: Rewrite `supabase/tests/payouts.test.sql` (failing)**

  Keep the owner, permission and anon checks. Drop the fee and half-cent checks. Update `plan(n)`. Assertions:
  - **Owner only:** Max calling `save_payout(null, '2026-12-17', 300, '', array[]::uuid[])` → `42501` 'Only the owner can record payouts'.
  - **Shared ids refused:** Vlad's `save_payout` with a `'sub'` id → 'Subscriptions and services are returned automatically'.
  - **Automatic linking:** a payout dated `2026-12-17` with no ids links e1 (`'sub'`, 12 Dec). A `'services'` expense dated `2026-12-20` stays waiting.
  - **Editing:** re-saving the payout with date `2026-12-11` unlinks e1; re-saving with `2026-12-17` links it again and keeps a picked `'other'`.
  - **Undo:** `delete_payout` returns `expense_ids` with the picked `'other'` only, and e1 waits again. `save_payout` with the returned fields re-links both.
  - **Total:** returned total larger than the amount → 'The expenses returned add up to more than the payout'.
  - **Kinds:** kind `'inv'` → `23514`; kind `'services'` lives.
  - **No fee columns:** `hasnt_column('public', 'payouts', 'fee_pct')`.

- [ ] **Step 2: Run it and see it fail**

  Run: `npm run test:db`
  Expected: `payouts.test.sql` FAIL. `stage1.test.sql` may fail on its own until the local database is reset; that's known.

- [ ] **Step 3: Write the migration**

  - **Expense kinds:** `update public.expenses set kind = 'other' where kind = 'inv';` then replace the check `expenses_kind_check` with `kind in ('sub', 'services', 'other', 'fee')`.
  - **Payout fee:** `alter table public.payouts drop column fee_pct, drop column fee_fixed_eur;`
  - **`save_payout`:** drop `save_payout(uuid, date, numeric, text, uuid[], numeric, numeric)`. Create the new one with `security definer`, `search_path = ''` and the same grants. In order:
    1. owner check; amount > 0;
    2. lock picked ids and the waiting shared rows (`payout_id is null and kind in ('sub','services') and date <= p_date`) `for update`;
    3. picked ids must exist, not belong to another payout, and not be shared;
    4. insert or update the payout;
    5. unlink from this payout its non-shared rows not in `ids`, and its shared rows with `date > p_date`;
    6. link the picked ids, then the waiting shared rows from step 2;
    7. if the `sum(amount_eur)` of this payout's rows `> p_amount`, raise 'The expenses returned add up to more than the payout'.
  - **`delete_payout`:** drop the fee fields from its JSON. `expense_ids` lists only the payout's non-shared rows.

- [ ] **Step 4: Apply locally and run the database tests**

  Run: `npx supabase migration up` then `npm run test:db`
  Expected: `payouts.test.sql .. ok`

- [ ] **Step 5: Expense types in the dialog (test first)**

  In `ExpenseDialog.test.tsx`:
  - the Type dropdown offers exactly `Subscription`, `Services`, `Other`;
  - with Subscription or Services the hint reads 'A shared cost: it comes off everyone's share right away and goes back to whoever paid in the next payout.';
  - with Other it reads 'Shows as “invested” for whoever paid, and goes back when Vlad picks it in a payout.'

  Run it (FAIL). Update `KIND`, the options and the hint. Run again (PASS).

- [ ] **Step 6: Remove the fee from the app, tests first**

  Change these tests:
  - **`money.test.ts`:** drop the `withdrawalFee` tests. `payoutBreakdown(p300, [exp 20 by M, linked], [p1])` gives `parts { V: 140, M: 70, B: 70 }`, `back { M: 20 }`, `total { V: 140, M: 90, B: 70 }`. The property test checks Σ `total` = amount in cents.
  - **`PayoutDetails.test.tsx`:** drop the fee test. Header '€35.60 withdrawn · Вивід за грудень'.
  - **`PayoutDialog.test.tsx`:** drop the fee field and fee preview tests. Saving a plain payout calls `savePayout` with `{ date: kyivToday(), amount_eur: 500, note: '', expense_ids: [] }`.
  - **`Operations.test.tsx`:** drop the fee row test.
  - **`DashboardPage.test.tsx`:**
    - 'Vlad withdrew €300.00';
    - Max: 'you got €90.00 (share of profit €70.00 + investments €20.00)';
    - Vlad: 'you got €140.00 (share of profit €140.00)'.
  - **Fixtures:** drop `fee_pct` / `fee_fixed_eur` everywhere.
  - **`api.int.test.ts`:** drop the fee test. The picked-expense test uses kind `'other'`. Add 'a payout returns waiting subscriptions by itself, and undo after delete re-links them':
    1. a `'sub'` dated `2026-12-03`;
    2. `savePayout({ date: '2026-12-04', amount_eur: 50, note: '', expense_ids: [] })` → linked;
    3. `deletePayout` → `expense_ids: []`, unlinked;
    4. `savePayout(gone)` → linked again.

  Run: `npx vitest run`
  Expected: FAIL.

  Then make them pass:
  - `types.ts` and `api.ts` as in Interfaces;
  - `money.ts`: remove `withdrawalFee` and `afterFee`; `payoutBreakdown` splits `amount` directly;
  - `PayoutDialog`: remove the fee inputs, the fee line, the fee prefill and the "fee takes the whole payout" check;
  - `PayoutDetails`: header is withdrawn plus note;
  - `Operations`: payout row without fee;
  - Dashboard: latest payouts as tested.

  Run: `npx tsc --noEmit && npm test`
  Expected: PASS.

  Run `npm run test:int` only after Max agrees to `npx supabase db reset`.

- [ ] **Step 7: Commit**

  ```bash
  git add docs/superpowers supabase/migrations/20261217000002_shared_costs.sql supabase/tests/payouts.test.sql src
  git commit -m "Services expense type, no withdrawal fee on payouts, shared costs returned by save_payout"
  ```

### Task 2: Shared costs count in everyone's share at once

**Files:**
- Modify: `src/lib/money.ts`, `src/dashboard/DashboardPage.tsx`, `src/deals/NetDiagram.tsx`, `src/deals/DealsPage.tsx`, `src/deals/Operations.tsx`, the dashboard's stylesheet
- Test: `src/lib/money.test.ts`, `src/dashboard/DashboardPage.test.tsx`, `src/deals/NetDiagram.test.tsx`, `src/deals/Operations.test.tsx`

**Interfaces:**
- Consumes: `ExpenseKind` (Task 1).
- Produces, in `money.ts`:
  - `isShared(kind: ExpenseKind): boolean`
  - `paidBy(expenses: Expense[]): Record<string, number>`: each payer's total, no filtering.
  - `invested(expenses: Expense[]): Record<string, number>`: waiting (`payout_id == null`) non-shared only.
  - `g2gShares(balance: number, expenses: Expense[], period: SharePeriod | undefined): Record<string, number>`: `sharesOf(balance − waiting shared, period)` plus each payer's waiting shared. This value is raw and can be negative.
  - `payoutSplit` takes `back` from `paidBy`.

- [ ] **Step 1: Failing unit tests**
  - `g2gShares(100, [sub 6 by M waiting, other 10 by B waiting], p1)` → `{ V: 47, M: 29.5, B: 23.5 }`. `invested(same)` → `{ B: 10 }`.
  - `g2gShares(0, [sub 6 by M waiting], p1)` → `{ V: -3, M: 4.5, B: -1.5 }`.
  - A returned shared expense changes nothing in either function.
  - `payoutSplit` still gives `back` for a returned sub.

- [ ] **Step 2: Run, see them fail; implement; run, PASS**

  Run: `npx vitest run src/lib/money.test.ts`

- [ ] **Step 3: Failing component tests**
  - **Dashboard.** Data: deal €400, payout €300, x1 sub returned, x2 VPN Other €10 by Bogdan waiting, x3 WoW sub €6 by Max waiting.
    - Max: `my-share` `€29.50`, no `my-invested`.
    - Bogdan: `my-share` `€23.50`; `my-invested` contains `Invested` and `€10.00`.
    - Vlad: `€47.00`.
    - Attention lists 'Bogdan · VPN €10.00 waits to be returned' and nothing for 'WoW subscription'.
    - No deals or payouts, one waiting sub €6 by Bogdan, me = Max → `my-share` `€0.00`.
  - **NetDiagram.** Deal €400, x1 sub €20 by Max waiting, x2 Other €10 by Bogdan. Texts contain `€190.00`, `€115.00`, `€95.00`, `+ €10.00 invested`, and no `+ €20.00 invested`.
  - **Operations.** A waiting shared row reads 'shared, paid by Max, returned in the next payout · Subscription · entered by Max'. A waiting Other row keeps 'invested by Bogdan, to return · Other · …'.

- [ ] **Step 4: Run, see them fail**

  Run: `npx vitest run src/dashboard src/deals/NetDiagram.test.tsx src/deals/Operations.test.tsx`

- [ ] **Step 5: Implement**
  - **Dashboard:**
    - the big number is `Math.max(0, g2gShares(...)[me.id])`;
    - an "Invested" column (`data-testid="my-invested"`) sits beside it behind a vertical divider, shown only when > 0, and replaces the "+ … invested, waiting to be returned" line;
    - `Attention` leaves out shared costs.
  - **NetDiagram:** each partner's amount is `Math.max(0, g2gShares(...))`, and `inv = invested(...)`.
  - **DealsPage caption:** 'On G2G now: {balance} (income {income} − payouts {paidOut}). Subscriptions and services come off the top and go back to whoever paid; the rest is split {split} by current shares. “+ invested” is Other spending, returned when Vlad picks it in a payout.' Keep the in-progress sentence.
  - **Operations:**
    - the shared row reads as tested;
    - the hint above the table: 'Income is each deal’s final amount after commission. Subscriptions and services go back to whoever paid in the next payout; Other spending goes back when Vlad picks it. The rest of each payout is split by shares.'

- [ ] **Step 6: Run all unit tests**

  Run: `npx tsc --noEmit && npm test`
  Expected: PASS.

- [ ] **Step 7: Commit**

  Message: "Subscriptions and services count in everyone's share at once; Other shows as Invested on the dashboard"

### Task 3: Payout form returns shared costs by itself

**Files:**
- Modify: `src/lib/money.ts`, `src/deals/PayoutDialog.tsx`
- Test: `src/lib/money.test.ts`, `src/deals/PayoutDialog.test.tsx`

**Interfaces:**
- Consumes: `isShared`, `payoutSplit` (Task 2).
- Produces: `waitingShared(expenses: Expense[], date: string): Expense[]`. It returns the shared expenses with `payout_id == null` and a date on or before `date`, sorted by date then id.

- [ ] **Step 1: Failing tests**

  Data: baseData plus a waiting sub €6 'Bot subscription' by Max dated `2026-12-12`.
  - **`waitingShared`:** gives that sub for `2026-12-17` and nothing for `2026-12-11`.
  - **Automatic line:** the dialog shows 'Returned automatically: Max · Bot subscription €6.00', with no checkbox for the sub. An Other expense ('VPN' €10 by Bogdan) has one.
  - **Future-dated sub:** a sub dated `2099-01-01` is not in the automatic line.
  - **Preview:** amount 100 → 'Max gets €6.00 back · €94.00 split: Vlad €47.00 · Max €23.50 · Bogdan €23.50'. With VPN ticked → 'Max gets €6.00 back · Bogdan gets €10.00 back · €84.00 split: Vlad €42.00 · Max €21.00 · Bogdan €21.00'.
  - **Save:** `savePayout` is called with `expense_ids: ['x2']`; shared costs are never sent.
  - **Too little:** amount 5 → 'Subscriptions and services waiting (€6.00) add up to more than this payout.'
  - **Editing:** a payout that already returned a sub lists it in the automatic line.

- [ ] **Step 2: Run, see them fail**

  Run: `npx vitest run src/lib/money.test.ts src/deals/PayoutDialog.test.tsx`

- [ ] **Step 3: Implement**
  - **Checkbox list:** non-shared waiting expenses, or this payout's own.
  - **Automatic list:** `waitingShared(data.expenses, date)` plus the shared costs already linked to the payout being edited.
  - **Preview and the "picked add up to more" check:** run `payoutSplit(amount, [...auto, ...picked], periodAt(periods, date))`.
  - **Too-little check:** the error above, checked before the picked-expenses check.

- [ ] **Step 4: Run all unit tests**

  Run: `npx tsc --noEmit && npm test`
  Expected: PASS.

- [ ] **Step 5: Commit**

  Message: "Payout form returns subscriptions and services by itself"

### Task 4: Check it all and release

- [ ] **Step 1: Build**

  Run: `npm run build`
  Expected: PASS.

- [ ] **Step 2: Database and integration tests**

  With Max's OK, run `npx supabase db reset`, then `npm run test:db` and `npm run test:int`.
  Expected: all PASS.

- [ ] **Step 3: Browser check on the dev server**
  - add a Subscription, a Services and an Other;
  - the dashboard share and the Invested column;
  - Income split;
  - a payout with the automatic line and its details window;
  - phone width.

- [ ] **Step 4: Release, with Max's OK**
  - apply the migration to production (project `lgpmssifxsxugijyrkxd`);
  - push `main`;
  - wait until the new bundle on https://guyscorptracker.prokofmaxwork.workers.dev contains 'Returned automatically'.

---

## Addendum: Other returned in parts

Spec: the spec's last section, "Доповнення: Other повертається частинами". Same Global Constraints. The changes go into the same unreleased migration `20261217000002_shared_costs.sql`. The local database gets the same statements applied by hand, without a reset.

### Task 5: Database and data shape for partial returns

**Interfaces:**
- **Types:** `ExpenseReturn = { payout_id: string; amount_eur: number }` and `Expense.returns?: ExpenseReturn[]` (Other only).
- **`PayoutInput`:** `{ id?; date; amount_eur; note; returns: { expense_id: string; amount_eur: number }[]; shared_ids?: string[] }`. It replaces `expense_ids`.
- **SQL:** `save_payout(p_id uuid, p_date date, p_amount numeric, p_note text, p_returns jsonb, p_shared_ids uuid[] default null)`. `delete_payout` JSON carries `returns` and `shared_ids`.

- [ ] **pgTAP (RED first).** Calls use `'[]'::jsonb` for no returns. Assertions:
  - Max can only `SELECT` `payout_returns`.
  - A sub in `p_returns` → 'Subscriptions and services are returned automatically'.
  - VPN (€10, Other) returned €4 in f1 → one row (f1, e2, 4.00).
  - A second payout returns the other €6 → lives. €1 more → 'That is more than is left to return of an expense'.
  - A partly returned expense cannot be updated or deleted (`is_empty`).
  - `delete_payout(f1)` → `returns` `[{"expense_id": e2, "amount_eur": 4.00}]` and its `shared_ids`. The rows are gone.
  - Undo via `save_payout(f1, …, that returns, that shared_ids)` brings back the same rows.
  - The existing edit, shared and too-little checks are kept, with jsonb calls.
- [ ] **Migration:**
  - add the table, grants and RLS;
  - move returned Other into it, then add the `payout_id` check;
  - replace the two expense policies;
  - rewrite `save_payout` / `delete_payout` as the spec says;
  - lock the expense rows of `p_returns` `for update`.

  Apply the new statements locally by hand. `npm run test:db` → PASS.
- [ ] **API:**
  - `loadAll` selects `expenses` with `payout_returns(payout_id, amount_eur)` and maps it to `returns`;
  - `savePayout` passes `p_returns`;
  - `deletePayout` returns `returns` and `shared_ids`;
  - `restoreRow` drops `returns` too;
  - fixtures: an Other with `payout_id` becomes `returns: [{ payout_id, amount_eur: <whole> }]`.
- [ ] **Integration test:** return €4 of a €10 Other, delete, Undo → the same `returns` come back. `npm run test:int` → PASS.
- [ ] **Commit:** "Other spending can be returned in parts: payout_returns, save_payout takes amounts"

### Task 6: What is left of Other, everywhere it shows

**Interfaces:** `money.ts` gains `leftEur(x: Expense, exceptPayoutId?: string): number`. `invested` counts what is left of Other. `payoutBreakdown(p, expenses, periods)` puts each Other in at the amount this payout returned.

- [ ] **Unit tests (RED first):**
  - `leftEur` of Computer €1000 with `returns [{po1, 200}]` → 800; with `except po1` → 1000;
  - `invested` → `{ V: 800 }`;
  - `payoutBreakdown(po1 €300)` → `back { V: 200 }`, `parts { V: 50, M: 25, B: 25 }`, `total { V: 250, M: 25, B: 25 }`.
- [ ] **Component tests (RED first):**
  - **Dashboard:** VPN €10 with €4 returned → Bogdan's `my-invested` reads €6.00, and Attention reads 'Bogdan · VPN €6.00 waits to be returned'.
  - **Operations:** the partly returned row reads '€200.00 of €1,000.00 returned, €800.00 to return · Other · entered by Vlad', with no edit or delete buttons. The payout row lists 'Vlad · Computer €200.00'.
  - **PayoutDetails:** 'Investment back: Computer +€200.00'.
- [ ] **Implement, run `npx tsc --noEmit && npm test` → PASS, commit:** "What is left of Other shows as Invested, in Operations and in payouts"

### Task 7: Payout form returns an amount of each Other

- [ ] **Tests (RED first).** Data: Computer €1000 Other by Vlad, nothing else.
  - **Prefill:** ticking Computer shows 'Return now: Computer' prefilled `1000`.
  - **Partial preview:** setting 200 with amount 300 → preview 'Vlad gets €200.00 back · €100.00 split: Vlad €50.00 · Max €25.00 · Bogdan €25.00'.
  - **Save:** save → `returns: [{ expense_id: 'x3', amount_eur: 200 }]`.
  - **Too much:** 900 when €800 is left → "That's more than the €800.00 left of Computer."
  - **Partly returned:** a Computer with €200 already returned is listed as '… · Computer · €800.00'.
  - **Editing:** editing a payout prefills its own amount.
  - **Existing tests:** those that tick VPN now expect `returns: [{ expense_id: 'x2', amount_eur: 10 }]`.
- [ ] **Implement:**
  - the amount per ticked Other comes from `leftEur(x, payout?.id)`, and the label shows that left amount;
  - the checks come before the save;
  - the preview uses the entered amounts.
- [ ] **Run `npx tsc --noEmit && npm test` → PASS, commit:** "Payout form: return all or part of each Other"

### Task 8: Check and review

Run:
- `npm run build`, `npm run test:db`, `npm run test:int`;
- a browser check of a partial return end to end: form, details, Operations, dashboard;
- one fresh whole-branch review of the addendum's commits.
