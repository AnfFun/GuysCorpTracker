# WoWForever Farm site, stage 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the prototype into a real site with three logins, a persistent database, the Gold farm and G2G deals tabs, and a personal profile page. Wallet is out of scope.

**Architecture:** A static React SPA (Vite) talks straight to Supabase (Postgres, Auth, RLS) through supabase-js. The host serves only static files, so the same build deploys to Vercel or Cloudflare Pages. All money and gold maths lives in pure, unit-tested functions. The UI ports the prototype's CSS and markup one to one.

**Tech Stack:** Node 24, npm, Vite 8, React 19, TypeScript, React Router 8 (declarative mode: `BrowserRouter`/`Routes`/`Route`/`NavLink` from `react-router`), `@supabase/supabase-js` 2, Vitest with Testing Library and jsdom, Supabase CLI via `npx supabase` with local Docker, pgTAP via `supabase test db`.

**Spec:** `docs/superpowers/specs/2026-12-16-wowforever-farm-site-design.md` (Ukrainian). Visual reference: `prototype/index.html` and `DESIGN.md`.

## Global Constraints

- The host serves only static files: no server code. Ship both `vercel.json` (rewrite all to `/index.html`) and `public/_redirects` (`/* /index.html 200`).
- The `service_role` key never goes into frontend code or the repository. The frontend reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- English UI copy. Wording is reused from the prototype wherever the prototype has it.
- Look and behaviour match `prototype/index.html` and `DESIGN.md`: the metro world, red-black soft contrast, Fira Sans Condensed and Fira Sans.
- PC and phone are equal. The mobile layout (bottom bar, reflowed tables) matches the prototype at 390px width.
- Dates are calendar days in `Europe/Kyiv`.
- Not built at this stage:
  - Wallet (balances, payouts, transactions);
  - G2G sync (no "Sync with G2G" button);
  - notifications;
  - sign-up;
  - "Forgot password";
  - adding new lines in the UI.
- Equal rights for the three partners. The only exception: tax % and display name are editable only by their owner.
- Commits are made on the branch `feat/site-stage-1`. Commit messages carry no `Co-Authored-By` line (user rule).
- Test passwords exist only in `supabase/seed.sql`, never in chat or other files.

## Review Focus

1. **A decimal typed with a comma or spaces** ("10,5", "1 380.5") is read as 10.5 and 1380.5, never as NaN or 10. Tested in Task 2 (`parseNum`).
2. **A deal saved near midnight** belongs to the Kyiv calendar day, not the UTC one: `2026-12-15T22:30:00Z` is 16 Dec. Tested in Task 2 (`kyivDateOf`).
3. **Two partners log the same bot and day.** The second save updates the existing entry and does not fail or duplicate. Tested in Task 3 (unique constraint) and Task 4 (upsert).
4. **Deleting a bot that has records** is refused with the message "This bot has entries or deals. Archive it instead." Nothing is deleted. Tested in Task 3 (restrict) and Task 4 (message).
5. **The database is unreachable** (paused Supabase project, offline phone). The page shows "Couldn't load data." with a Retry button instead of a blank or crashed page. Tested in Task 4 (`DataProvider`).

---

### Task 1: Scaffold, styles, prototype move

**Files:**
- Move: `index.html` → `prototype/index.html`
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/app.css`, `src/test/setup.ts`, `vercel.json`, `public/_redirects`, `.env.example`, `.gitignore`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces:
  - `npm run dev`, `npm run build` (`tsc --noEmit && vite build`), `npm test` (`vitest run`), `npm run test:db` (`supabase test db`);
  - `src/styles/app.css` holds the prototype's whole `<style>` block;
  - `src/App.tsx` exports `App`.

- [ ] **Step 1:** `git switch -c feat/site-stage-1`, then move the prototype to `prototype/index.html`.
- [ ] **Step 2:** Write `package.json` with the stack above, at the latest versions. If `tsc` from TypeScript 7 fails on the setup, pin TypeScript 6. Then run `npm install`.
- [ ] **Step 3:** Copy the prototype's `<style>` block verbatim into `src/styles/app.css` and its font `<link>`s into `index.html`. Write `.env.example` with the two `VITE_` variables. Add `.env.local`, `node_modules`, `dist` and `supabase/.temp` to `.gitignore`. Write `vercel.json` and `public/_redirects` as in Global Constraints.
- [ ] **Step 4:** Write the failing test `src/App.test.tsx`: `render(<App />)` inside `MemoryRouter` at `/login` shows `screen.getByRole('heading', {name: /WoWForever/i})`.
- [ ] **Step 5:** Run `npm test`. Expected: FAIL, because `App` doesn't exist yet.
- [ ] **Step 6:** Implement `App` with a placeholder `/login` route that renders the prototype's login heading.
- [ ] **Step 7:** Run `npm test && npm run build`. Expected: PASS, and `dist/` contains `index.html` and `_redirects`.
- [ ] **Step 8:** Commit: `Scaffold Vite React app, move prototype`.

### Task 2: Pure calculations and formatting

**Files:**
- Create: `src/lib/types.ts`, `src/lib/dates.ts`, `src/lib/format.ts`, `src/lib/money.ts`
- Test: `src/lib/dates.test.ts`, `src/lib/format.test.ts`, `src/lib/money.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `Slug = 'vlad'|'max'|'bogdan'`
  - `Profile {id, slug, display_name, initial, tax_pct: number|null, is_owner}`
  - `Line {id, name, is_live}`
  - `Bot {id, line_id, name, vm: string|null, color, archived_at: string|null, created_by}`
  - `FarmEntry {id, bot_id, date, gold_per_hour, hours, note, created_by, updated_by}`
  - `Deal {id, bot_id, occurred_at, gold_qty, amount_eur, status: 'done'|'in_progress', source: 'manual'|'g2g', created_by}`
  - `Expense {id, date, amount_eur, kind: 'sub'|'inv'|'other'|'fee', note, paid_by: string|null, created_by}`
  - `SharePeriod {id, starts_on, parts: Record<string, number>}`, where `parts` maps a profile id to a percentage.
  - All dates are `YYYY-MM-DD` strings; all amounts are `number`.
- Produces (`dates.ts`):
  - `kyivToday(now?: Date): string`
  - `kyivDateOf(iso: string): string`
  - `addDays(date: string, n: number): string`
- Produces (`format.ts`):
  - `parseNum(s: string): number` (NaN when invalid)
  - `goldParts(x: number): {sign: ''|'−', g: number, s: number, c: number}`
  - `eur(x: number, signed?: boolean): string`
  - `dm(date)`, `dmy(date)`, `rel(date, today)`
  - `whereN(botName): string`
  - `shortN(botName): string`
- Produces (`money.ts`):
  - `earn(e): number`
  - `farmTotals(entries, since: string, botId?): {gold, hours}`
  - `avgPricePerGold(deals, today): number`
  - `totals(deals, expenses): {income, expenses, profit}`
  - `partnerProfit(deals, expenses, periods): Record<string, number>`
  - `currentPeriod(periods, today): SharePeriod`

- [ ] **Step 1: Write the failing tests** with these exact cases:
  - `parseNum('10,5') === 10.5`, `parseNum('1 380.5') === 1380.5`, `parseNum('1,234.5') === 1234.5`, `Number.isNaN(parseNum('abc'))`;
  - `kyivDateOf('2026-12-15T22:30:00Z') === '2026-12-16'`;
  - `kyivToday(new Date('2026-07-01T21:30:00Z')) === '2026-07-02'`;
  - `addDays('2026-12-31', 1) === '2027-01-01'`;
  - `goldParts(1380.1783)` deep-equals `{sign: '', g: 1380, s: 17, c: 83}`, and `goldParts(-0.5).sign === '−'`;
  - `eur(17.8) === '€17.80'`, `eur(7.8, true) === '+€7.80'`, `eur(0.004) === '€0.00'`;
  - `whereN('Alliance-PvP-Europe') === 'EU-PVP-Alliance'`;
  - `earn({gold_per_hour: 10.5, hours: 12}) === 126`;
  - `avgPricePerGold` uses only deals of the last 30 days with `gold_qty > 0`: deals 100g/€11 and 50g/€5 give `16/150`; no deals give `0`;
  - `totals`: completed deals €11 + €6.80 and expenses €5 + €5 give `{income: 17.8, expenses: 10, profit: 7.8}`. A deal with status `in_progress` is not counted.
  - `partnerProfit`, one period 50/25/25:
    - a 100g/€11 deal gives Vlad 5.5, Max 2.75, Bogdan 2.75;
    - deals of €17.80 and expenses of €10 give 3.9 / 1.95 / 1.95.
  - `partnerProfit`, two periods. 50/25/25 from 2026-01-01 with profit €40 before the change; 40/30/30 from 2026-12-10 with a €10 deal on 2026-12-12. Result: Vlad 24, Max 13, Bogdan 13. Each deal is assigned by `kyivDateOf(occurred_at)`, each expense by its `date`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, because the modules don't exist.
- [ ] **Step 3:** Implement the functions:
  - `format.ts`: port of `num`, `G`, `E`, `dm`, `dmy`, `rel`, `whereN`, `shortN` from `prototype/index.html`. `eur` uses `Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR', currencyDisplay: 'narrowSymbol'})`.
  - `dates.ts`: uses `Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Kyiv'})`.
  - `money.ts`: `partnerProfit` sorts the periods by `starts_on`. Each row goes to the last period whose `starts_on <= row date`. The function sums `(income − expenses) × pct / 100` per period.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Add pure gold and money calculations with tests`.

### Task 3: Database schema, RLS, seeds

**Files:**
- Create:
  - `supabase/config.toml` (from `npx supabase init`)
  - `supabase/migrations/20261216000001_stage1.sql`
  - `supabase/seed.sql` (local only)
  - `supabase/setup-production.sql`
- Test: `supabase/tests/stage1.test.sql`

**Interfaces:**
- Produces:
  - tables `profiles`, `lines`, `bots`, `farm_entries`, `deals`, `expenses`, `share_periods`, `share_period_parts`, with the columns, types and checks from the spec's «Схема даних»;
  - function `is_partner() returns boolean`;
  - RPC `set_shares(parts jsonb)`, where `parts` is `[{profile_id, pct}]`;
  - three local test users `vlad@test.local`, `max@test.local`, `bogdan@test.local`.

- [ ] **Step 1: Write the failing pgTAP tests** in `supabase/tests/stage1.test.sql`:
  - **Access through RLS:**
    - as `anon`, `select count(*) from deals` is 0;
    - as an authenticated user with no profile row, `select count(*) from farm_entries` is 0;
    - as `vlad`, inserting a deal succeeds, and `created_by` equals vlad's id.
  - **Farm entries:** inserting a second `farm_entries` row with the same `(bot_id, date)` throws `23505`.
  - **Bots:** deleting a bot that has a farm entry throws `23503`.
  - **Shares:**
    - `set_shares` with 33.33 / 33.33 / 33.33 throws;
    - with 33.33 / 33.33 / 33.34 it succeeds and creates a period with `starts_on = (now() at time zone 'Europe/Kyiv')::date`;
    - calling it again the same day leaves one period for that date;
    - a direct `insert into share_periods` as `vlad` fails.
  - **Profiles:** as `max`, `update profiles set tax_pct = 9 where slug = 'vlad'` changes 0 rows, and updating his own `tax_pct` changes 1.
- [ ] **Step 2:** Run `npx supabase start && npm run test:db`. Expected: FAIL, because the tables don't exist.
- [ ] **Step 3: Write the migration.**
  - Columns, defaults and checks:
    - `created_by default auth.uid()`;
    - an audit trigger sets `updated_by = auth.uid()` and `updated_at = now()` on update;
    - foreign keys to `bots` use `on delete restrict`;
    - checks: `hours between 0 and 24`, `gold_per_hour >= 0`, `gold_qty > 0`, `amount_eur > 0`, enum `check`s for `kind`, `status` and `source`.
  - `is_partner()` is `security definer stable` and checks that `profiles` has a row with `id = auth.uid()`.
  - RLS on every table:
    - data tables: select, insert, update and delete for `is_partner()`;
    - `profiles`: select for partners; update only `id = auth.uid()`; `revoke update` on the table, then `grant update (display_name, initial, tax_pct)` to `authenticated`;
    - share tables: select only, no write policies.
  - `set_shares` is `security definer`:
    - requires `is_partner()` and exactly the three profiles, each with `pct >= 0`;
    - requires a sum of exactly 100;
    - deletes today's period, then inserts the new one.
- [ ] **Step 4: Write the seeds.**
  - `seed.sql`: three users in `auth.users` with `crypt(<password>, gen_salt('bf'))`, plus matching `auth.identities` rows (provider `email`). Then their profiles: Vlad 'V' `is_owner`, Max 'M', Bogdan 'B'. Then:
    - the line WoWForever;
    - the bots Alliance-PvP-Europe (`Project_08122258`, `#d63c47`) and Alliance-PvE-Europe (`Project_11120132`, `#cfc7bd`);
    - a share period 50/25/25 from 2026-01-01.
  - `setup-production.sql`: the same, except profiles are created from existing `auth.users` by three email placeholders that Max fills in.
- [ ] **Step 5:** Run `npx supabase db reset && npm run test:db`. Expected: PASS.
- [ ] **Step 6:** Commit: `Add Supabase schema, RLS, share periods and seeds`.

### Task 4: Supabase client, data layer, auth

**Files:**
- Create: `src/lib/supabase.ts`, `src/data/api.ts`, `src/data/DataProvider.tsx`, `src/auth/AuthProvider.tsx`, `src/auth/RequireAuth.tsx`, `src/auth/LoginPage.tsx`
- Modify: `src/App.tsx`
- Test: `src/data/DataProvider.test.tsx`, `src/auth/LoginPage.test.tsx`, `src/data/api.int.test.ts` (run by `npm run test:int` against local Supabase)

**Interfaces:**
- Consumes: the Task 2 types, the Task 3 tables and the `set_shares` RPC.
- Produces (`api.ts`):
  - `loadAll(): Promise<AllData>`, where `AllData = {profiles, lines, bots, farm, deals, expenses, periods}`;
  - `saveFarmEntry(e)`: upsert `onConflict: 'bot_id,date'`;
  - `saveDeal(d)`, `saveExpense(x)`: insert when there is no `id`, update otherwise;
  - `deleteRow(table, id): Promise<Row>`: returns the deleted row for Undo;
  - `restoreRow(table, row)`: inserts the row again with the same `id`;
  - `addBot({name, vm, color})`, `archiveBot(id)`;
  - `deleteBot(id)`: on error `23503` throws `Error('This bot has entries or deals. Archive it instead.')`;
  - `setShares(parts: {profile_id, pct}[])`;
  - `updateMyProfile({display_name, initial, tax_pct})`;
  - `changePassword(pw)` (`supabase.auth.updateUser`).
- Produces (providers and routes):
  - `useAuth(): {session, me: Profile|null, signIn(email, pw), signOut()}`;
  - `useData(): {data: AllData|null, error: string|null, reload(): Promise<void>}`;
  - routes `/login`, `/farm` (default after sign-in), `/deals`, `/profile`; every route except `/login` is wrapped in `RequireAuth`.

- [ ] **Step 1: Write the failing tests:**
  - `DataProvider`: with `loadAll` mocked to reject, the page shows "Couldn't load data." and a "Retry" button. Clicking Retry calls `loadAll` again. A `visibilitychange` to visible calls `loadAll` again.
  - `LoginPage`: when `signIn` rejects with `Invalid login credentials`, the page shows "Wrong email or password." and keeps the email field filled.
  - Integration, signed in as Vlad:
    - two `saveFarmEntry` calls for the same bot and date leave one row with the second values;
    - `deleteBot` on a bot with a farm entry rejects with the archive message;
    - `deleteRow` followed by `restoreRow` restores a deal with the same `id`.
- [ ] **Step 2:** Run `npm test` and `npm run test:int`. Expected: FAIL.
- [ ] **Step 3:** Implement.
  - The supabase client is created once from the `VITE_` variables.
  - `AuthProvider` listens to `onAuthStateChange`.
  - A signed-in user with no profile row sees "This account has no access." and a Sign out button.
- [ ] **Step 4:** Run `npm test` and `npm run test:int`. Expected: PASS.
- [ ] **Step 5:** Commit: `Add Supabase data layer, auth and routes`.

### Task 5: Shell, toasts, profile, settings

**Files:**
- Create: `src/shell/Shell.tsx`, `src/shell/Toast.tsx`, `src/shell/Dialog.tsx`, `src/profile/ProfilePage.tsx`, `src/settings/SettingsDialog.tsx`
- Test: `src/settings/SettingsDialog.test.tsx`, `src/profile/ProfilePage.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `useData`, `api.setShares`, `api.updateMyProfile`, `api.changePassword`, `currentPeriod`.
- Produces:
  - `useToast(): {show(msg: string, undo?: () => Promise<void>)}`;
  - `<Dialog open onClose title>`, which wraps the native `<dialog>` like the prototype;
  - the `Shell` layout used by every signed-in route.

- [ ] **Step 1: Write the failing tests:**
  - `SettingsDialog`:
    - with shares 50 / 25 / 20 it shows "Total: 95% (must be 100%)" and the Save button is disabled;
    - with 40 / 30 / 30 Save calls `setShares` with three parts;
    - it shows "Current shares since 1 Jan 2026" and lists earlier periods read-only.
  - `ProfilePage`:
    - Max's own page shows editable Display name and Tax %;
    - email and current share are plain text;
    - "Change password" with mismatched fields shows "Passwords don't match." and does not call `changePassword`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Port the shell and implement the profile.**
  - Port the prototype shell markup and classes:
    - sidebar lines (one line, WoWForever);
    - station nav with Gold farm and G2G deals only;
    - a "Manual entry" block in place of the G2G sync status;
    - the Kyiv clock;
    - the top bar with the gear (Settings) and the me-menu (Profile, Settings, Sign out);
    - the mobile bottom bar.
  - Drop the prototype pill, "Sign in as", "Reset test data", Wallet and the "Auction cut" field.
  - Profile page: as in the spec's «Особистий кабінет».
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Add app shell, toasts, profile page and share settings`.

### Task 6: Gold farm tab

**Files:**
- Create: `src/farm/FarmPage.tsx`, `src/farm/EntryForm.tsx`, `src/farm/BotCards.tsx`, `src/farm/FarmChart.tsx`, `src/farm/HistoryTable.tsx`, `src/farm/NewBotDialog.tsx`, `src/ui/Gold.tsx` (renders `goldParts` with the prototype's `.gd`/`.cg`/`.cs`/`.cc` markup)
- Test: `src/farm/EntryForm.test.tsx`, `src/farm/BotCards.test.tsx`

**Interfaces:**
- Consumes: `useData`, `useToast`, `api.saveFarmEntry/deleteRow/restoreRow/addBot/archiveBot/deleteBot`, `earn`, `farmTotals`, `avgPricePerGold`, `kyivToday`.
- New bot colour: `PAL[activeBots.length % PAL.length]` with `PAL = ['#d63c47','#cfc7bd','#8f8197','#b5835f','#6f93a6','#9aa36d']`.

- [ ] **Step 1: Write the failing tests:**
  - `EntryForm`:
    - when an entry exists for the selected bot and today, the heading reads "Editing entry for <d Mon>" and the button reads "Update entry";
    - hours `25` shows "Both numbers must be 0 or more, hours up to 24." and does not save;
    - an archived bot is not in the Bot select.
  - `BotCards`:
    - a bot with today's entry shows "Logged today";
    - a bot whose last entry was yesterday shows "Last entry yesterday, none today";
    - "Archive bot" calls `archiveBot`;
    - when `deleteBot` rejects, its message appears in a toast.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Port `rFarm` and its form logic from the prototype into these components, using the copy and layout as they are. Deleting from the history uses `deleteRow`, then a toast with Undo (`restoreRow`). Each history row shows the author's initial (`created_by` → profile `initial`). Empty states use the prototype copy ("No entries yet", "Log first").
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Add Gold farm tab`.

### Task 7: G2G deals tab

**Files:**
- Create: `src/deals/DealsPage.tsx`, `src/deals/DealDialog.tsx`, `src/deals/ExpenseDialog.tsx`, `src/deals/DealsTable.tsx`, `src/deals/Operations.tsx`, `src/deals/NetDiagram.tsx`
- Test: `src/deals/DealDialog.test.tsx`, `src/deals/Operations.test.tsx`

**Interfaces:**
- Consumes: `useData`, `useToast`, `api.saveDeal/saveExpense/deleteRow/restoreRow`, `totals`, `partnerProfit`, `currentPeriod`, `whereN`, `eur`.
- A new deal saves `status: 'done'`, `source: 'manual'`, and `occurred_at` = the chosen Kyiv date with the current time.

- [ ] **Step 1: Write the failing tests:**
  - `DealDialog`:
    - gold `0` or amount empty shows an error and does not save;
    - 100 and "11,00" save `gold_qty: 100, amount_eur: 11`;
    - opening an existing deal pre-fills it, and Save calls `saveDeal` with its `id`.
  - `Operations`: with the fixture from Task 2 (€11 + €6.80 deals, €5 + €5 expenses) the summary shows Income €17.80, Expenses −€10.00, Our profit (potential) €7.80. An expense paid by Max reads "<note> (Max)", and one with `paid_by` null reads "<note> (G2G money)".
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Port `rDeals` and the deal and expense dialogs.**
  - `NetDiagram` ports `drawNet`, `trains` and `trace` and redraws on resize, like the prototype's `ResizeObserver`. Partner terminals show the current % and `partnerProfit`.
  - Deals and expenses rows get Edit and Delete actions; Delete is followed by an Undo toast. Each row shows the author's initial.
  - Empty states use the prototype copy: "No deals yet" and "No operations yet".
  - The "Sync with G2G" button and the payout dialog are not ported.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Add G2G deals tab with operations and income split`.

### Task 8: Setup docs and end-to-end check

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write `README.md`:**
  - local run: `npx supabase start`, `npx supabase db reset`, `.env.local` from `npx supabase status`, `npm run dev`;
  - production setup, Max's steps from the spec:
    - create the project;
    - disable sign-ups;
    - create three users;
    - apply the migration;
    - run `setup-production.sql` with the emails;
  - deploy on Vercel or Cloudflare Pages: build command `npm run build`, output `dist`, the two env vars;
  - how to reset a forgotten password in the Supabase dashboard.
- [ ] **Step 2:** Run `npm test && npm run test:int && npm run test:db && npm run build`. Expected: everything passes.
- [ ] **Step 3: Check in the built-in browser against local Supabase, at 1440×900 and 390×844.** Each of these must work:
  - signing in as Max;
  - logging a farm entry, then editing it;
  - adding a deal and an expense, then editing and deleting them with Undo;
  - archiving a bot;
  - changing shares to 40/30/30 and seeing the diagram update;
  - changing your own tax % and display name;
  - signing out;
  - signing in as Vlad and seeing Max's records with an "M" initial.

  Screenshots are compared with `prototype/index.html` at the same widths.
- [ ] **Step 4:** Commit: `Add README with setup and deploy steps`.
