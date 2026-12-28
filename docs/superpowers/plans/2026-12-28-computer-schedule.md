# Computer schedule Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/computer` page where the three partners book the shared PC for this week and the next, with each partner's next booking on Profile and Dashboard.

**Architecture:** One table `pc_bookings` with an exclusion constraint against overlaps and own-rows-only RLS. Bookings load with everything else in `loadAll`. All time arithmetic lives in pure functions in `src/lib/schedule.ts`.

**Tech Stack:** what the project has already: Postgres (Supabase), React 19, Vitest, pgTAP. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-28-computer-schedule-design.md`

## Global Constraints

- Local only: no commit, no push, no change to the production database (Max, 28.12.2026).
- Apply the migration with `npx supabase migration up --local`, never `db reset`: the local database may hold test data.
- English UI. Kyiv time. 30-minute steps, at most 24 hours.
- The site's own Dropdown and Dialog, no system select or date fields. Targets at least 44px.
- Red marks the reader's own bookings only; light text sits on `--red`, never on `--redl`.

## Review Focus

- A booking across midnight shows on both days and blocks both (Task 2).
- Two bookings that touch (14:00 end, 14:00 start) do not clash (Tasks 1, 2).
- Editing a booking does not clash with itself (Task 2).
- Someone books the same time while the form is open: a readable message, not a Postgres error (Task 3).
- The clock change days (28 Mar 2027, 31 Oct 2027) give the right instants (Task 2).

---

### Task 1: Table and API

**Files:** create `supabase/migrations/20261228182157_pc_bookings.sql`, `supabase/tests/pc_bookings.test.sql`; modify `src/lib/types.ts`, `src/data/api.ts`, `src/data/api.int.test.ts`, `src/test/fixtures.ts`.

**Produces:** `Booking { id; profile_id; starts_at; ends_at; created_at? }`, `AllData.bookings: Booking[]` (sorted by start, from this week's Monday on), `saveBooking({ id?, starts_at, ends_at }): Promise<Booking>`, table name `'pc_bookings'` accepted by `deleteRow` and `restoreRow`.

- [x] pgTAP, failing first: exact privileges; a partner books and is recorded as its owner; overlap refused with `23P01`; touching bookings accepted; booking for someone else refused with `42501`; another partner's row survives update and delete; off-step, reversed and over-24-hour times refused with `23514`; a stranger sees nothing.
- [x] Migration; `npx supabase migration up --local`; `npm run test:db` passes.
- [x] Integration test: save, clash message `Someone has already booked part of this time.`, delete, undo.

### Task 2: Time arithmetic

**Files:** modify `src/lib/dates.ts`; create `src/lib/schedule.ts`, `src/lib/schedule.test.ts`.

**Produces:**
- `dates.ts`: `kyivAt(date, minutes): string` (ISO instant), `kyivMinutes(iso): number`, `weekStart(date): string` (Monday).
- `schedule.ts`: `dayBlocks(bookings, date): { b: Booking; from: number; to: number }[]`, `clash(bookings, start, end, exceptId?): Booking | undefined`, `pcNow(bookings, now): { busy: Booking | null; until: string | null; next: Booking | null }`, `nextOf(bookings, profileId, now): Booking | undefined`, `dayLabel(date, today): string`, `span(b): string`, `wait(ms): string`.

- [x] Tests for each function including the Review Focus cases, then the code.

### Task 3: Page, form and navigation

**Files:** create `src/computer/ComputerPage.tsx`, `src/computer/BookingDialog.tsx`, their tests; modify `src/App.tsx`, `src/shell/Shell.tsx`, `src/ui/Icon.tsx`, `src/ui/Dropdown.tsx` (long lists scroll to the active option), `src/styles/site.css`, `src/styles/app.css` (five bottom slots).

- [x] Tests: a booking lands on its day; own bookings are buttons, others are text; Next week switches days; the form refuses a clash naming who and when; refuses a past time; saves the right instants across midnight; edit and delete call the API.

### Task 4: Your next time

**Files:** create `src/computer/NextTime.tsx`, `src/computer/NextTime.test.tsx`; modify `src/profile/ProfilePage.tsx`, `src/dashboard/DashboardPage.tsx`.

- [x] Tests: now, upcoming, nothing booked; another partner's booking is never shown as yours.

### Task 5: Check

- [x] `npm test`, `npm run test:db`, `npm run test:int`, `npm run build`.
- [x] In the browser: book, edit, delete, clash, across midnight, phone width.
