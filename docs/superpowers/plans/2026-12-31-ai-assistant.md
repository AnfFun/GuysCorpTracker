# AI assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pulsing circle on every page opens a chat with a pirate assistant that answers questions about the site's data and prepares deals, bookings, expenses, payouts, bots, shares and profile changes as cards a person saves with one button.

**Architecture:** The existing Cloudflare Worker gets one route, `/api/assistant`: it checks the partner's Supabase session, adds the API key, the system prompt and the tool list, and relays Claude's stream. The browser runs the tool loop: read tools answer from the data the site already loads, action tools only draw a card. A card is saved by the same functions the forms use, with the rights of whoever is signed in.

**Tech Stack:** what the project has, plus `@anthropic-ai/sdk` `^1.25.0` (dependency), `wrangler` `^4.177.0` and `fake-indexeddb` `^6.2.9` (dev dependencies). No database change.

**Spec:** `docs/superpowers/specs/2026-12-31-ai-assistant-design.md` (approved by Max, 31.12.2026)

## Global Constraints

- Work in the main checkout on branch `assistant` (the trial files are not in git, so a worktree would miss them). The first commit is the spec and this plan. Commit after each task, only the task's own files: `.impeccable/` has changes that are not ours. Never push: a push to `main` goes live for all three partners, so Max decides when.
- No `Co-Authored-By` or other Claude line in commits.
- The repository is public. No API key, no `.dev.vars`, no real order screenshot, no address of the computer goes into git. The trial files live in `.superpowers/assistant-trial/` (ignored).
- Nothing is written to the database without a person pressing a button on a card or in a form.
- Figures come from the site's code, never from the model.
- Model `claude-sonnet-5-6`, effort `medium`, `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`. At most 12 steps per message.
- A conversation's `messages` are only ever appended to. `system` and `tools` never vary by person, date or page.
- UI text in English, cards and errors in the site's plain voice. The assistant answers in the language it is written to.
- Automatisation (AH batch helper, Scripts, File transfer) and passwords are out of the assistant's reach.
- Kyiv time, 30-minute booking steps, bookings to the end of next week. Targets at least 44px. Signal Scarlet is not used for the circle.
- Checks for every task: `npm test`, `npm run build`. Integration and database tests are never run at the same time as each other.

## Review Focus

- A double tap on **Add deal** saves one deal, not two (Task 4).
- Stop, or a lost connection, between a tool call and its answer: Try again continues, and the API never gets an unanswered tool call (Task 5).
- A booking that ends at midnight or runs past it, "21:00–00:00", is three hours, not a negative stretch (Task 2).
- A chat left open past midnight: "today" in the next message is the new day (Task 5).
- A picture the browser can't read (HEIC from an iPhone, a broken file) gives a sentence, not a silent nothing (Task 5).

## Files

| File | Responsibility |
|---|---|
| `worker/index.ts` | the route: who may use it, limits, errors, the relayed stream |
| `worker/prompt.ts` | `SYSTEM`: rules and character |
| `worker/tools.ts` | `TOOLS`: names, descriptions, input schemas |
| `src/lib/figures.ts` | figures now computed inside page components |
| `src/data/actions.ts` | `ActionCtx`, shared by all save functions |
| `src/deals/dealActions.ts`, `src/computer/bookingActions.ts` | check, save, delete, undo: used by form and card |
| `src/assistant/types.ts` | `Action`, `Card`, `Item`, `Chat` |
| `src/assistant/read.ts` | read tools |
| `src/assistant/propose.ts` | action tools: input to card |
| `src/assistant/cards.ts` | what a card says, saving it, noticing it is stale |
| `src/assistant/transport.ts` | talking to `/api/assistant` |
| `src/assistant/loop.ts` | the tool loop |
| `src/assistant/store.ts`, `src/assistant/images.ts` | IndexedDB; shrinking pictures |
| `src/assistant/voice.ts` | Ukrainian speech to text, by the browser |
| `src/assistant/useAssistant.ts` | state of the chat |
| `src/assistant/Assistant.tsx`, `Chat.tsx`, `CardView.tsx`, `src/styles/assistant.css` | circle, window, card |
| `src/assistant/trial/` | the run against the real model |

---

## Stage 1

### Task 1: Figures and reload that answers

Pages keep looking exactly as they do.

**Files:**
- Create: `src/lib/figures.ts`, `src/lib/figures.test.ts`
- Modify: `src/data/DataProvider.tsx`, `src/data/DataProvider.test.tsx`, `src/dashboard/DashboardPage.tsx:53-57`, `src/deals/DealsTable.tsx:30-34,84-85`, `src/deals/Operations.tsx:81-83`

**Interfaces — Produces:**
```ts
// figures.ts
export const myShareNow = (data: AllData, meId: string | undefined, today: string): number; // never below 0
export interface DealTotals { count: number; gold: number; amount: number; mine: number; perGram: number | null } // perGram: amount ÷ gold of deals with gold
export const dealTotals = (deals: Deal[], periods: SharePeriod[], meId: string | undefined): DealTotals;
export const moneyIn = (data: AllData, r: Range): { income: number; paidOut: number }; // done deals and payouts of the period
export const expenseTotal = (expenses: Expense[]): number;
// DataProvider: reload resolves to what it loaded, or null when it failed (the old data stays)
reload: () => Promise<AllData | null>;
```

- [ ] **Step 1: Failing tests**

```ts
test('my share is never below zero', () => {
  const data = { ...baseData(), expenses: [exp({ kind: 'sub', amount_eur: 100, paid_by: V })] }; // nothing on the platforms
  expect(myShareNow(data, M, '2026-12-31')).toBe(0);
});
test('deal totals: gold, amount, my share, price per gram', () => {
  const t = dealTotals([deal({ gold_qty: 300, amount_eur: 33 }), deal({ gold_qty: 100, amount_eur: 11.01 })], baseData().periods, M);
  expect(t).toEqual({ count: 2, gold: 400, amount: 44.01, mine: 11, perGram: 0.110025 });
});
test('income of a period leaves out deals in progress and other months', () => { /* done 33 in Dec, in_progress 50 in Dec, done 20 in Nov, payout 10 in Dec → { income: 33, paidOut: 10 } */ });
// DataProvider.test.tsx
test('reload gives the new data, and null when loading fails while the old data stays on the page', async () => { … });
```
`mine` above: 33 × 25% = 8.25, 11.01 × 25% = 2.75, in whole cents through `dealShare`.

- [ ] **Step 2:** `npx vitest run src/lib/figures.test.ts src/data/DataProvider.test.tsx` → FAIL.
- [ ] **Step 3:** Write `figures.ts` by moving the expressions out of the three components, and use it there. Change `reload`.
- [ ] **Step 4:** `npm test` → all pass, with no existing test edited except `DataProvider.test.tsx`. `npm run build` → passes.
- [ ] **Step 5:** Commit `Figures the pages show come from one place`.

### Task 2: Deal and booking actions shared by form and card

**Files:**
- Create: `src/data/actions.ts`, `src/deals/dealActions.ts`, `src/deals/dealActions.test.ts`, `src/computer/bookingActions.ts`, `src/computer/bookingActions.test.ts`
- Modify: `src/deals/DealDialog.tsx`, `src/deals/DealsTable.tsx:38-50`, `src/computer/BookingDialog.tsx`, their tests (added cases only)

**Interfaces — Produces:**
```ts
// data/actions.ts
export interface ActionCtx { reload: () => Promise<AllData | null>; show: (msg: string, undo?: () => Promise<void> | void) => void }

// dealActions.ts
export interface DealDraft { bot_id: string; platform: Platform; date: string; gold: number; amount: number }
export const dealProblem = (d: DealDraft): string | null;   // the form's three messages, in its order: gold, amount, bot
export async function storeDeal(d: DealDraft, deal: Deal | null, ctx: ActionCtx): Promise<Deal>;  // keeps the time of day when the date is unchanged; same toasts as now
export async function removeDeal(deal: Deal, ctx: ActionCtx): Promise<void>;                      // throws; the caller shows the error

// bookingActions.ts
export interface BookingDraft { dates: string[]; from: number; len: number }  // minutes; from + len may pass 1440
export const rowsOf = (d: BookingDraft): Times[];
export const bookingProblems = (d: BookingDraft, booking: Booking | null, w: { bookings: Booking[]; profiles: Profile[]; meId?: string; now: number }): { date: string; text: string }[];
export async function storeBooking(d: BookingDraft, booking: Booking | null, ctx: ActionCtx): Promise<Booking[]>;
export async function removeBooking(b: Booking, ctx: ActionCtx): Promise<void>;

// forms
DealDialog: new optional prop draft?: DealDraft (fills the fields, also over `deal`); onSaved?: (saved: Deal) => void
BookingDialog Draft: { booking: Booking; to?: BookingDraft } | (Hours & { date: string; dates?: string[] }); new optional onSaved?: (saved: Booking[]) => void
```

- [ ] **Step 1: Failing tests**

```ts
test('an edited deal keeps its time of day unless the date changes', async () => {
  await storeDeal({ ...draft, date: '2026-12-12' }, { ...old, occurred_at: '2026-12-12T10:00:00Z' }, ctx);
  expect(saveDeal).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', occurred_at: '2026-12-12T10:00:00Z' }));
});
test('a new deal can be undone, an edited one has no undo', async () => { /* show called with 'Deal of €33.00 added' + function; 'Deal of €33.00 updated' + undefined */ });
test('21:00 for three hours ends at midnight, for five at 02:00 the next day', () => {
  expect(rowsOf({ dates: ['2027-01-01'], from: 1260, len: 180 })).toEqual([{ starts_at: kyivAt('2027-01-01', 1260), ends_at: kyivAt('2027-01-02', 0) }]);
  expect(rowsOf({ dates: ['2027-01-01'], from: 1260, len: 300 })[0].ends_at).toBe(kyivAt('2027-01-02', 120));
});
test('problems name the day and who has it', () => { /* two dates, one taken by Vlad 18:00–21:00 → [{ date: '2027-01-01', text: 'Vlad has it 18:00–21:00.' }] */ });
// DealDialog.test.tsx: opens filled in from a draft; the draft wins over the deal being edited
// BookingDialog (ComputerPage.test.tsx): two dates of next week open pressed; an edit opens on `to`
```

- [ ] **Step 2:** Run the four test files → the new cases FAIL.
- [ ] **Step 3:** Move the logic out of `DealDialog.submit`, `DealsTable.remove` and `BookingForm` (`rowOn`, `problem`, `submit`, `remove`) into the action files. The forms keep parsing typed text and showing errors.
- [ ] **Step 4:** `npm test` → existing cases unchanged and green. `npm run build` → passes.
- [ ] **Step 5:** Commit `Deals and bookings are saved by functions a form is not needed for`.

### Task 3: The Worker

**Files:**
- Create: `worker/index.ts`, `worker/prompt.ts`, `worker/tools.ts`, `worker/index.test.ts`, `.dev.vars.example`
- Modify: `wrangler.jsonc`, `vite.config.ts` (test include `worker/**/*.test.ts`; `server.proxy['/api'] = 'http://localhost:8787'`), `tsconfig.json` (include `worker`), `.gitignore` (`.dev.vars`), `package.json` (`"dev:api": "wrangler dev --port 8787"`), `.claude/launch.json` (`api`, port 8787)

**Interfaces — Produces:**
```ts
export interface Env { ANTHROPIC_API_KEY?: string; SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string }
export const VERSION: Promise<string>; // first 12 hex digits of SHA-256 over JSON.stringify([MODEL, SYSTEM, TOOLS])
export async function handle(req: Request, env: Env, deps?: { fetch?: typeof fetch; client?: Anthropic }): Promise<Response>;
export default { fetch: (req: Request, env: Env) => handle(req, env) };
export type Refusal = 'signin' | 'forbidden' | 'updated' | 'too_big' | 'busy' | 'credits' | 'off' | 'failed'; // body of every error: { "error": Refusal }
```

| Request | Answer |
|---|---|
| `GET /api/assistant` | 200 `{ "version": … }`; 503 `off` when a secret is missing |
| `POST` without a bearer token, or Supabase answers 401 | 401 `signin` |
| `is_partner` is false | 403 `forbidden` |
| `version` in the body differs from `VERSION` | 409 `updated` |
| body over 4 MB | 413 `too_big` |
| Claude: `RateLimitError`, `OverloadedError` | 429 `busy` |
| Claude: `PaymentRequiredError`, or a 400 whose message contains `credit balance is too low` | 402 `credits` |
| anything else | 502 `failed`; the reason goes to the log, without the conversation |
| other paths under `/api/` | 404 |

`POST` body: `{ version: string; messages: BetaMessageParam[] }`, nothing else is read. The check of the partner is `POST ${SUPABASE_URL}/rest/v1/rpc/is_partner` with `apikey` and the person's bearer token. The call:
```ts
client.beta.messages.stream({
  model: MODEL, max_tokens: 16000, output_config: { effort: 'medium' },
  system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools: TOOLS,
  cache_control: { type: 'ephemeral' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', messages,
})
```
`await stream.withResponse()` before answering, so an API error still becomes a status; then `new Response(stream.toReadableStream())`. Tool inputs here are a few short fields, so `eager_input_streaming` stays off and the API keeps checking them.

**Tools of stage 1** (`bot` is the name the site shows, `EU-PVP-Alliance`; dates `YYYY-MM-DD`; times `HH:MM`; every schema has `additionalProperties: false`):

| Name | Input |
|---|---|
| `get_overview` | none |
| `list_deals` | `bot?`, `platform?`, `from?`, `to?` |
| `list_expenses` | `from?`, `to?`, `kind?`, `paid_by?` (`vlad`/`max`/`bogdan`) |
| `list_payouts` | `from?`, `to?`, `platform?` |
| `list_bookings` | `from?`, `to?` |
| `find_free_time` | `from`, `to`, `minutes`, `after?`, `before?` |
| `propose_deal` | `op` (`add`/`edit`/`delete`), `id?`, `bot?`, `platform?`, `date?`, `gold?`, `amount_eur?`, `replaces?` |
| `propose_booking` | `op`, `id?`, `dates?`, `from?`, `to?`, `replaces?` |

`replaces` is described as: "The id of the unsaved card this one corrects. Always set it when the person corrects a card in words; the old card loses its buttons."

**`SYSTEM`** starts from `.superpowers/assistant-trial/system.md`, whose rules passed 72 of 72. Change: the data comes from tools instead of `<site_data>`; actions go through `propose_*` instead of JSON; the output-format section goes; ids are never shown to people; when there is one active bot, it is taken without asking. Add: "Plain text, no Markdown."; "Don't open two answers in a row the same way, and don't tell people to press the button every time: the card already shows it."; "The joke is at most 15 words."; "If asked to talk normally, drop the character until the end of the conversation."; "Until stage 2, expenses, payouts, bots, shares and the profile can only be read: say where on the site to change them."

- [ ] **Step 1: Failing tests** (`// @vitest-environment node`, fake `deps`): one per row of the answer table, plus

```ts
test('Claude is never called for someone who is not a partner', async () => { … expect(stream).not.toHaveBeenCalled(); });
test('only the conversation comes from the browser', async () => {
  await handle(post({ version, messages, model: 'claude-opus-5-6', system: 'x', tools: [] }), env, deps);
  expect(stream.mock.calls[0][0]).toMatchObject({ model: 'claude-sonnet-5-6', messages });
  expect(stream.mock.calls[0][0].system[0].text).toBe(SYSTEM);
});
test('no answer carries the key', …);  // every body and header of the error cases
```

- [ ] **Step 2:** `npx vitest run worker` → FAIL.
- [ ] **Step 3:** `npm install @anthropic-ai/sdk@^1.25.0 && npm install -D wrangler@^4.177.0`. Write the Worker. In `wrangler.jsonc` add `"main": "./worker/index.ts"` and `"run_worker_first": ["/api/*"]` under `assets`.
- [ ] **Step 4:** Tests pass. `npm run build && npx wrangler deploy --dry-run --outdir .wrangler/dry` → bundles without errors. `grep -r "ANTHROPIC_API_KEY" dist` → nothing.
- [ ] **Step 5:** With local Supabase and `.dev.vars` holding a made-up key: `npm run dev:api`, then `curl -i localhost:8787/api/assistant` → 200 with a version; `curl -i -X POST localhost:8787/api/assistant -d '{}'` → 401; `curl -i localhost:8787/deals` → the site's HTML.
- [ ] **Step 6:** Commit `The Worker answers for the assistant`.

### Task 4: Tools and cards

**Files:** Create `src/assistant/types.ts`, `read.ts`, `propose.ts`, `cards.ts` and a test for each of the last three.

**Interfaces — Consumes:** Tasks 1 and 2; `TOOLS` from `worker/tools.ts` (in tests only).

**Produces:**
```ts
// types.ts
export type Action =
  | { type: 'deal'; op: 'add' | 'edit'; deal: Deal | null; draft: DealDraft } | { type: 'deal'; op: 'delete'; deal: Deal }
  | { type: 'booking'; op: 'add' | 'edit'; booking: Booking | null; draft: BookingDraft } | { type: 'booking'; op: 'delete'; booking: Booking };
export type CardState = 'open' | 'saving' | 'saved' | 'changed' | 'undone' | 'replaced'; // changed: saved through the form
export interface Card { id: string; action: Action; state: CardState; warning?: string; error?: string } // ids: c1, c2, …
export interface ToolEnv { data: AllData; stale: boolean; me: Profile; power: Power | null; now: number; cards: Card[]; nextId: () => string }
export interface ToolAnswer { content: string; isError?: boolean; card?: Card; replaces?: string }

// read.ts / propose.ts
export const READ: Record<string, (input: unknown, env: ToolEnv) => ToolAnswer>;
export const PROPOSE: Record<string, (input: unknown, env: ToolEnv) => ToolAnswer>;
export const runTool = (name: string, input: unknown, env: ToolEnv): ToolAnswer; // unknown name or a throw: isError

// cards.ts
export interface CardText { title: string; lines: { label: string; was?: string; now: string }[]; button: string }
export const cardText = (card: Card, data: AllData): CardText;
export const staleReason = (card: Card, data: AllData): string | null;
export async function saveCard(card: Card, ctx: ActionCtx & { data: AllData }, set: (patch: Partial<Card>) => void): Promise<void>;
```

What the read tools give (JSON in `content`; lists hold at most 50 rows, newest first, with `more: n`; each list carries its totals from `figures.ts`; when `env.stale`, `"stale": true`):
- `get_overview`: who is asking, bots, shares, balance per platform and in all, each partner's share now, `invested`, shared costs waiting.
- `list_expenses` rows say whether each is returned, partly returned (how much is left) or waiting.
- `list_bookings` adds the known power cuts, `power_known_for: [dates]` and when the schedule was updated.
- `find_free_time` uses `gaps` over other people's and your own bookings and known cuts, from now to the end of next week, and says for which of the days the power schedule isn't out.

What the action tools check, answering `isError` with the reason and no card: required fields present; bot is an active one (the answer lists them); date real and not in the future; `gold` and `amount_eur` above 0; `id` exists; a booking is one's own, on the half hour, at most 24 hours, its dates within one week and before the end of next week, no `bookingProblems`. `to` at or before `from` means the next day.

- [ ] **Step 1: Failing tests.** The ones that carry a decision:

```ts
test('every tool the Worker offers has code here, and no other', () => {
  expect(Object.keys({ ...READ, ...PROPOSE }).sort()).toEqual(TOOLS.map((t) => t.name).sort());
});
test('figures match the pages', () => { /* list_deals totals equal dealTotals; get_overview share equals myShareNow */ });
test('a missing platform gives no card', () => {
  const a = PROPOSE.propose_deal({ op: 'add', bot: 'EU-PVE-Alliance', gold: 300, amount_eur: 33 }, env);
  expect(a).toMatchObject({ isError: true }); expect(a.card).toBeUndefined(); expect(a.content).toContain('platform');
});
test('the same deal within 7 days, saved or on an open card, gets a warning', () => {
  // same bot, platform, gold and amount on 2026-12-24 for a card of 2026-12-31 → 'Looks like the deal of 24 Dec: 300 g, €33.00.'; on 2026-12-23 → none
});
test('a correction retires the card it replaces', () => { /* replaces: 'c1' → answer.replaces === 'c1'; an id of a saved card → isError */ });
test('21:00 to 00:00 is three hours', () => { expect(card.action.draft).toEqual({ dates: ['2027-01-01'], from: 1260, len: 180 }); });
test("someone else's booking can't be touched", …);  // isError, names the owner
test('a day the schedule is not out for is said to be unknown', …);
// cards.ts
test('an edit shows only what changes', () => { expect(cardText(edit, data).lines).toEqual([{ label: 'Gold', was: '300 g', now: '350 g' }]); });
test('two quick presses save once', async () => {
  await Promise.all([saveCard(card, ctx, set), saveCard(card, ctx, set)]); expect(saveDeal).toHaveBeenCalledTimes(1);
});
test('a deal changed by someone since is not overwritten', async () => { /* staleReason → 'This deal was changed in the meantime.'; deleted → 'This deal was deleted in the meantime.'; saveDeal not called */ });
test('undo in the toast marks the card undone', …);
test('the database error stays on the card, which can be pressed again', …); // state back to 'open', error set
test('no tool writes', () => { /* run every tool with valid input; no function of the mocked ../data/api was called */ });
```
Titles and buttons: `New deal`/`Add deal`, `Edit deal`/`Save deal`, `Delete deal`/`Delete`, `Book the computer`/`Book` (`Book 3 days`), `Move the booking`/`Save`, `Delete the booking`/`Delete`.

- [ ] **Step 2:** `npx vitest run src/assistant` → FAIL.
- [ ] **Step 3:** Write the four files. `saveCard` guards against a second press by the card's id in a module-level `Set`, since React state is not updated between two taps.
- [ ] **Step 4:** Tests and `npm run build` pass.
- [ ] **Step 5:** Commit `The assistant's tools: reading, and cards to save`.

### Task 5: Conversation: transport, loop, store, pictures

**Files:** Create `src/assistant/transport.ts`, `loop.ts`, `store.ts`, `images.ts`, a test for each; modify `src/auth/AuthProvider.tsx` (`signOut` drops the chat).

**Interfaces — Produces:**
```ts
// transport.ts
export type Failure = 'offline' | 'busy' | 'credits' | 'signin' | 'updated' | 'too_big' | 'off' | 'failed';
export class AssistantError extends Error { constructor(readonly kind: Failure) }
export async function probe(): Promise<string | null>;  // the version; null for anything that is not 200 JSON with one
export async function send(version: string, messages: BetaMessageParam[], o: { onText: (t: string) => void; signal: AbortSignal }): Promise<BetaMessage>;

// loop.ts
export type Stop = 'done' | 'refused' | 'cut' | 'steps';
export async function converse(messages: BetaMessageParam[], o: {
  send: (m: BetaMessageParam[]) => Promise<BetaMessage>; run: (name: string, input: unknown) => Promise<ToolAnswer>;
  onMessages: (m: BetaMessageParam[]) => void; onTool: (name: string) => void;
}): Promise<{ stop: Stop; tokens: number }>;
export const contextLine = (o: { now: number; me: Profile; page: string; events: string[] }): string;

// store.ts, keyed by user id
export type Item = { kind: 'user'; text: string; thumbs: string[] } | { kind: 'assistant'; text: string } | { kind: 'card'; card: Card };
export interface Chat { version: string; savedAt: number; messages: BetaMessageParam[]; items: Item[]; tokens: number }
export async function loadChat(uid: string, version: string, now: number): Promise<Chat | null>; // null after 12 h or for another version
export async function saveChat(uid: string, chat: Chat): Promise<void>;
export async function dropChat(uid: string): Promise<void>;

// images.ts
export const fit = (w: number, h: number, max?: number): { w: number; h: number }; // max 1568, never enlarges
export async function readPicture(file: File): Promise<{ block: BetaImageBlockParam; thumb: string }>; // JPEG 0.9 on white; throws 'Couldn't read that picture. Try a PNG or JPEG.'
```
`send` takes the token from `supabase.auth.getSession()`; on 401 it calls `refreshSession()` once and repeats, then `signin`. It reads the stream with `BetaMessageStream.fromReadableStream` from `@anthropic-ai/sdk/lib/BetaMessageStream`.

`contextLine` is the first text block of each of the person's messages: Kyiv date, weekday and time, who writes and whether they are the owner, the open page, and what happened to cards since (`c3 saved`, `c4 saved after changes in the form: 350 g`, `c5 undone`, `c6 not pressed`).

- [ ] **Step 1: Failing tests**

```ts
test('tools run only when Claude stopped for them', async () => { /* stop_reason 'max_tokens' with a tool_use block → run not called, stop 'cut', the turn is not in the history */ });
test('several calls are answered in one message, in order', …);
test('after 12 steps it stops', …);  // send called 12 times, stop 'steps'
test('a break between a call and its answer leaves a history that can be sent again', async () => {
  // send: tool_use, then rejects; every tool_use in the last onMessages has its tool_result; a second converse(history) goes on
});
test('thinking blocks go back untouched', …);
test('the date is of the moment of writing', () => {
  expect(contextLine({ ...o, now: Date.parse('2026-12-31T21:59:00Z') })).toContain('2026-12-31');
  expect(contextLine({ ...o, now: Date.parse('2026-12-31T22:01:00Z') })).toContain('2027-01-01');
});
test('an expired session is renewed once, then asks to sign in', …);
test('the probe takes the HTML of a host without the Worker for "no assistant"', …); // null
test("a chat is gone after 12 hours, for another version and for another partner, and after signing out", …); // import 'fake-indexeddb/auto'
test('a picture keeps its proportions and is never enlarged', () => {
  expect(fit(3136, 1568)).toEqual({ w: 1568, h: 784 }); expect(fit(400, 300)).toEqual({ w: 400, h: 300 });
});
test('a picture the browser cannot open says so', …); // createImageBitmap rejects
```

- [ ] **Step 2:** `npx vitest run src/assistant` → the new files FAIL.
- [ ] **Step 3:** `npm install -D fake-indexeddb@^6.2.9`. Write the files. A turn that ended in `refusal`, `max_tokens` or `schema_enforcement_failed`, or was aborted, is never added to `messages`.
- [ ] **Step 4:** Tests and `npm run build` pass.
- [ ] **Step 5:** Commit `The assistant's conversation: the loop, the stream, and a chat that survives a reload`.

### Task 6: The circle and the chat

**Files:**
- Create: `src/assistant/useAssistant.ts`, `voice.ts`, `voice.test.ts`, `Assistant.tsx`, `Chat.tsx`, `CardView.tsx`, `Assistant.test.tsx`, `src/styles/assistant.css`, `public/assistant.webp`
- Modify: `src/shell/Shell.tsx` (`<Assistant />` after `<nav className="bbar">`), `src/shell/Shell.test.tsx` (mock it), `src/main.tsx` (css), `src/styles/app.css` (`main` bottom padding), `src/ui/Icon.tsx` (`send`, `clip`, `stop`)

**Interfaces — Consumes:** everything above. **Produces:** `export function Assistant(): JSX.Element | null`.

- Picture: `cwebp -q 84 -crop 100 180 844 844 -resize 240 240 .superpowers/assistant-original.webp -o public/assistant.webp`.
- Circle: 60px, `right: 24px; bottom: 24px`, 2px `--ink`-family border `#cfc7bd`, ring scaling 1 → 1.55 and fading over 2.4s, z-index 45. Under 1024px `right: 16px; bottom: calc(84px + env(safe-area-inset-bottom, 0px))`. No ring while the chat is open or with `prefers-reduced-motion`. `main` bottom padding 100px, under 1024px 168px.
- Window: `role="dialog"`, name `Assistant`, not modal, 380px × `min(620px, 100dvh - 120px)`, above the circle, z-index 46 (the toast is 50). Up to 640px: the whole screen. Focus goes to the field on opening and back to the circle on closing.
- `useAssistant` calls `reload()` before the first tool of each message and gives the tools what it returned; on `null` they get the data on the page with `stale: true`. It keeps at most one request at a time.
- Pictures: paste, drop on the window, or the clip button (`accept="image/png,image/jpeg,image/webp,image/gif"`), up to 4 a message; a fifth gives `Up to 4 pictures in one message.` Each shows as a thumbnail with a button to take it off before sending.
- Voice (added by Max on 31.12.2026): a mic button beside the clip, `Speak Ukrainian`, pressed while it listens (`Stop listening`). `voice.ts`: `canListen(): boolean` and `listen({ onText, onEnd }): { stop(): void }` over `SpeechRecognition ?? webkitSpeechRecognition`, `lang: 'uk-UA'`, `interimResults: true`, `continuous: false` (Chrome on Android repeats words otherwise). The words go after what is typed, live, and are never sent by themselves. `onEnd(problem?)`: `not-allowed` and `service-not-allowed` → `The microphone is blocked. Allow it for this site in the browser.`; `no-speech` → `Didn't hear anything.`; `network` → `Voice input needs the internet.`; `audio-capture` → `No microphone found.`; `aborted` → nothing; anything else → `Voice input didn't work. Type instead.` Sending, closing the chat or New chat stops it.
- `Chat` is loaded with `React.lazy`, so the SDK stays out of the main bundle. The circle is absent when `probe()` gives `null`.
- Copy: `Assistant`, `New chat`, `Ask or paste a screenshot`, `Send`, `Stop`, `Attach a picture`, `Try again`. Examples in an empty chat: `Add a deal: EU-PVE-Alliance, Eldorado, 300 g, €33`, `Book the computer tomorrow evening for 3 hours`, `How much is my share now?`; pressing one fills the field.
- While working: `Reading deals…`, `Reading expenses…`, `Reading payouts…`, `Looking at the schedule…`, `Looking for free time…`, `Reading the balance…`, otherwise `Thinking…`.
- Failures: offline and failed `The assistant didn't answer.` + Try again; busy `Busy, try again in a minute.` + Try again; credits `The assistant is out of credits. It will be back when the monthly credits renew.`; signin `Your session has ended. Sign in again.`; updated `The site was updated. Reload the page.` + Reload; too_big `This chat is too long. Start a new one.`; refused `I can't help with that.`; cut and steps `The answer was cut off.` + Try again. Over 100 000 tokens: `This chat is getting long. A new one is faster and cheaper.`

- [ ] **Step 1: Failing tests** (fake `send` and `probe`):

```ts
test('no circle without the assistant behind it', …);
test('a phrase becomes a card, and Add deal saves it', async () => { /* → card 'New deal' with €33.00; press → saveDeal called once; card says 'Saved' and has no buttons */ });
test('a correction leaves one card with buttons', …);           // the old one says 'Replaced'
test('Edit opens the form filled in; saving there closes the card', …);
test('what was pressed reaches the next message', …);           // contextLine has 'c1 saved'
test('a screenshot pasted into the chat stays out of the page under it', () => { /* a document paste listener is not called */ });
test('Stop keeps what was written and frees the field', …);
test('answers come from data loaded after the question was asked', …);  // reload resolves to a new deal → the tool sees it
test('when the reload fails the assistant is told the data may be old', …);
test('a fifth picture is refused with a sentence', …);
// voice.test.ts, with a fake SpeechRecognition
test('it listens in Ukrainian and gives the words as they come', …);
test('each way it can fail has its sentence, and stopping it is not a failure', …);
// Assistant.test.tsx
test('dictated words go after the typed ones and wait to be sent', …);
test('without speech recognition there is no mic button', …);
test('the answer is text, never markup', …);                    // '<img src=x onerror=…>' appears as written
test('Enter sends, Shift+Enter does not; with a coarse pointer Enter makes a new line', …);
// App.test.tsx, with the data layer mocked
test('the chat stays open from one page to another', …);
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Build it. Paste is handled on the chat's root with `stopPropagation()`, because `src/transfer/Composer.tsx:46` and `src/batches/DraftPanel.tsx:74` listen on `document`.
- [ ] **Step 4:** `npm test`, `npm run build` pass; the main bundle grew by less than 15 KB (compare `vite build` output with the previous commit).
- [ ] **Step 5:** In the browser with `npm run dev` + `npm run dev:api`, at 1440, 900 and 375px: the circle clears the bottom bar and the last table row on `/deals`; the toast is above both; the phone keyboard doesn't hide the field; pasting on `/transfer` and `/ah-batch` goes to the chat only when it has the focus; forms open above the chat.
- [ ] **Step 6:** Commit `The assistant is on every page`.

### Task 7: The real model, and going live with stage 1

**Needs from Max first:** the credits linked to a Console organization, a workspace with a $200 limit and its key in `.dev.vars` (never in chat); 2–3 order screenshots without buyers' names, saved to `.superpowers/assistant-trial/shots/real/`.

**Files:** Create `src/assistant/trial/cases.ts`, `src/assistant/trial/stage1.trial.ts`, `vitest.trial.config.ts`, script `test:trial`; modify `README.md`, `PRODUCT.md`, `DESIGN.md`.

- [ ] **Step 1:** `cases.ts`: 20 phrases from `.superpowers/assistant-trial/run.mjs` (t01–t17, t22–t24), two of them as dictated (`триста золота на ельдораді пве прийшло тридцять три євро`, `забронюй комп на завтра з дев'ятої вечора на три години`), as `{ id; who; say: string[]; want: (cards: Card[], text: string) => string | null }`, and the drawn and real screenshots. The trial runs `converse` with the real `runTool` on fixed data and calls Claude through `@anthropic-ai/sdk` with the Worker's `MODEL`, `SYSTEM` and `TOOLS`; six at a time, so it takes about a minute. It prints per case: right or wrong, what was wrong, the reply, seconds, dollars; and in the end the totals.
- [ ] **Step 2:** `npm run test:trial`. **Pass:** at least 18 of 20 phrases right the first time, and not one card with a silently wrong amount, gold, bot or platform, screenshots included. Below that: fix `SYSTEM`, repeat; still below: the same run on `claude-opus-5-6`, and Max chooses. Average above $0.08: try effort `low`, then ask Max.
- [ ] **Step 3:** If the real screenshots show an order number: say so to Max, with the proposal to keep it in `deals.g2g_order_no` for the duplicate check. Don't build it unasked.
- [ ] **Step 4:** Send Max the replies to judge the tone.
- [ ] **Step 5:** Docs: README (what the assistant is, `.dev.vars`, `dev:api`, the three secrets, `test:trial`), PRODUCT (users can also ask the assistant; Automatisation is out of its reach), DESIGN (circle, card).
- [ ] **Step 6:** Check that the production database has `deals.platform` (migration `20261231150010`): a read of `information_schema.columns`, nothing else.
- [ ] **Step 7:** Commit. **Stop and ask Max** before the merge to `main` and the push. After the deploy Max adds `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` as secrets of the Worker; until then the circle is hidden, because `GET` answers 503.
- [ ] **Step 8:** On the live site: one deal added and undone, one booking made and deleted, one question. In the Worker's metrics look at CPU time per request: near or over 10 ms, change the relay to pass Claude's response body through unparsed and read it in the browser with the SDK's SSE reader.

---

## Stage 2

### Task 8: Expenses and payouts

**Files:** Create `src/deals/expenseActions.ts`, `src/deals/payoutActions.ts`, tests; modify `ExpenseDialog.tsx`, `PayoutDialog.tsx`, `Operations.tsx:84-112`, `src/assistant/{types,propose,cards,read}.ts`, `worker/tools.ts`, `worker/prompt.ts`.

**Interfaces — Produces:**
```ts
export interface ExpenseDraft { note: string; amount: number; date: string; kind: 'sub' | 'services' | 'other'; paid_by: string }
export const expenseProblem / storeExpense / removeExpense  // same shapes as for deals
export interface PayoutDraft { platform: Platform; amount: number; date: string; note: string; returns: PayoutReturn[] }
export const payoutPlan = (d: PayoutDraft, payout: Payout | null, data: AllData): { auto: Expense[]; waiting: Expense[]; there: number; split: Split | null; problem: string | null };
export const storePayout / removePayout
ExpenseDialog, PayoutDialog: draft? and onSaved? as in DealDialog
```
Tools: `propose_expense` (`op`, `id?`, `what?`, `amount_eur?`, `date?`, `kind?`, `paid_by?`, `replaces?`), `propose_payout` (`op`, `id?`, `platform?`, `amount_eur?`, `date?`, `note?`, `returns?: { id, amount_eur }[]`, `replaces?`), `preview_payout` (`platform`, `amount_eur`, `date?`, `returns?`).

- [ ] **Step 1: Failing tests:** `payoutPlan` gives the form's five messages and split (move the cases of `PayoutDialog.test.tsx` that are pure arithmetic); `propose_payout` from Max → isError naming Vlad, no card; from Vlad with Other expenses waiting and no `returns` → isError listing each with what is left of it; `returns: []` → a card whose lines say `Not returned: Bogdan · Proxy server €18.00`; the card shows returned, waiting and who gets what; an expense already returned can't be edited or deleted; `amount_eur` above what the platform holds → a card with the form's warning.
- [ ] **Step 2–4:** Run (FAIL), move the logic out of the forms, add the tools, run all tests and the build.
- [ ] **Step 5:** Commit `The assistant handles expenses and payouts`.

### Task 9: Bots, shares and profile

**Files:** Create `src/settings/settingsActions.ts`, test; modify `Bots.tsx`, `SettingsDialog.tsx`, `ProfilePage.tsx`, the same assistant and worker files.

**Interfaces — Produces:** `storeBot({ name, vm }, data, ctx)`, `retireBot(bot, ctx)`, `sharesProblem(parts: Record<string, number>): string | null`, `storeShares(parts, ctx)`, `profileProblem({ name, initial })`, `storeProfile({ name, initial }, me, ctx & { refreshMe })`. Tools: `propose_bot` (`op`: `add`/`archive`, `name?`, `vm?`, `bot?`, `replaces?`), `propose_shares` (`vlad`, `max`, `bogdan`, `replaces?`), `propose_profile` (`name?`, `initial?`, `replaces?`). Their cards have no Edit button.

- [ ] **Step 1: Failing tests:** shares from Max → isError naming Vlad; 40/30/20 → `Total: 90% (must be 100%)`; 33.333 → the two-decimals message; the shares card says they apply from today; an archived bot is not offered again; a profile change touches only one's own row.
- [ ] **Step 2–4:** as in Task 8. In `SYSTEM` drop the sentence about stage 2.
- [ ] **Step 5:** Commit `The assistant handles bots, shares and the profile`.

### Task 10: Stage 2 on the real model, and live

- [ ] 20 more phrases in `stage2.trial.ts` (expenses 6, payouts as Vlad 5, payouts and shares as Max 3, bots 3, profile 2, password 1), the pass mark of Task 7. Repeat stage 1's 20: they must still pass.
- [ ] README and PRODUCT: the full list of actions. Commit. **Stop and ask Max** before pushing.
