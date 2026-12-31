import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { env, expense, world } from '../test/assistant';
import { V, vlad } from '../test/fixtures';
import { cardText, saveCard, staleReason } from './cards';
import { PROPOSE } from './propose';
import { READ } from './read';
import type { Card } from './types';

const api = vi.hoisted(() => ({ saveExpense: vi.fn(), savePayout: vi.fn(), deletePayout: vi.fn(), deleteRow: vi.fn(), restoreRow: vi.fn() }));
vi.mock('../data/api', () => api);

let data: AllData, card: Card;
const set = (p: Partial<Card>) => { card = { ...card, ...p }; };
const show = vi.fn();
const ctx = () => ({ data, reload: vi.fn(async () => data), show });
const call = (tool: string, input: object, over = {}) => PROPOSE[tool](input, env({ data, ...over }));
const refused = (tool: string, input: object, over = {}) => { const a = call(tool, input, over); expect(a.card).toBeUndefined(); expect(a.isError).toBe(true); return a.content; };
const made = (tool: string, input: object, over = {}): Card => { const a = call(tool, input, over); if (!a.card) throw new Error(a.content); return a.card; };
const byVlad = { me: vlad };
const lines = (c: Card) => cardText(c, data).lines.map((l) => (l.was ? `${l.label}: ${l.was} → ${l.now}` : `${l.label}: ${l.now}`));
const VPN = { op: 'add', what: 'VPN', amount_eur: 10, kind: 'services' };
const OUT = { op: 'add', platform: 'g2g', amount_eur: 300, returns: [] };

beforeEach(() => {
  data = world();
  show.mockReset();
  for (const f of Object.values(api)) f.mockReset();
  api.saveExpense.mockResolvedValue({ id: 'new' });
  api.savePayout.mockResolvedValue('new');
  api.deleteRow.mockImplementation(async (_t, id) => ({ id }));
});

test('an expense is paid by the person asking, today, unless they say otherwise', () => {
  const c = made('propose_expense', VPN);
  expect(cardText(c, data)).toMatchObject({ title: 'New expense', button: 'Add expense' });
  expect(lines(c)).toEqual(['What for: VPN', 'Amount: €10.00', 'Date: 31 Dec 2026', 'Type: Services', 'Paid by: Max']);
  expect(lines(made('propose_expense', { ...VPN, paid_by: 'bogdan', date: '2026-12-29' }))).toEqual(expect.arrayContaining(['Paid by: Bogdan', 'Date: 29 Dec 2026']));
});

test('what an expense lacks is asked for', () => {
  expect(refused('propose_expense', { op: 'add', amount_eur: 10 })).toMatch(/what, kind/);
  expect(refused('propose_expense', { ...VPN, what: '  ' })).toContain('Say what the money was for.');
  expect(refused('propose_expense', { ...VPN, date: '2027-01-05' })).toContain('future');
  expect(refused('propose_expense', { ...VPN, kind: 'fee' })).toContain('sub, services, other');
});

test('an expense a payout has returned stays as it is', () => {
  data.expenses[1].payout_id = 'p1';
  data.expenses[0].returns = [{ payout_id: 'p1', amount_eur: 5 }];
  for (const id of ['e1', 'e2']) for (const op of ['edit', 'delete']) expect(refused('propose_expense', { op, id, amount_eur: 1 })).toContain('already returned');
});

test('a change of an expense shows only what changes, a deletion all of it', () => {
  expect(lines(made('propose_expense', { op: 'edit', id: 'e1', amount_eur: 20, paid_by: 'max' }))).toEqual(['Amount: €18.00 → €20.00', 'Paid by: Bogdan → Max']);
  expect(refused('propose_expense', { op: 'edit', id: 'e1', amount_eur: 18 })).toContain('Nothing changes');
  expect(lines(made('propose_expense', { op: 'delete', id: 'e1' }))[0]).toBe('What for: Proxy server');
  expect(refused('propose_expense', { op: 'delete', id: 'nope' })).toContain('list_expenses');
});

test('the same expense entered twice is pointed out, and asked about once more if it came meanwhile', async () => {
  expect(made('propose_expense', { op: 'add', what: 'proxy server', amount_eur: 18, kind: 'other', paid_by: 'bogdan' }).warning).toBe('Looks like the expense of 27 Dec: Proxy server, €18.00.');
  card = made('propose_expense', VPN);
  data = { ...data, expenses: [...data.expenses, expense({ id: 'e9', date: '2026-12-31', note: 'VPN', kind: 'services', amount_eur: 10, paid_by: card.action.type === 'expense' && card.action.op === 'add' ? card.action.draft.paid_by : '' })] };
  await saveCard(card, ctx(), set);
  expect(api.saveExpense).not.toHaveBeenCalled();
  expect(card).toMatchObject({ state: 'open', warning: expect.stringContaining('Looks like the expense of 31 Dec') });
  await saveCard(card, ctx(), set);
  expect(api.saveExpense).toHaveBeenCalledTimes(1);
});

test('an expense card saves, and one returned or changed since does not', async () => {
  card = made('propose_expense', VPN);
  await saveCard(card, ctx(), set);
  expect(api.saveExpense).toHaveBeenCalledWith(expect.objectContaining({ note: 'VPN', amount_eur: 10, kind: 'services' }));
  expect(card.state).toBe('saved');
  card = made('propose_expense', { op: 'edit', id: 'e1', amount_eur: 20 });
  data = { ...data, expenses: data.expenses.map((x) => ({ ...x, returns: [{ payout_id: 'p1', amount_eur: 1 }] })) };
  expect(staleReason(card, data)).toBe('A payout has returned this expense in the meantime.');
  data = { ...data, expenses: [] };
  expect(staleReason(card, data)).toBe('This expense was deleted in the meantime.');
});

test('only Vlad has payout cards', () => {
  for (const op of ['add', 'edit', 'delete']) expect(refused('propose_payout', { ...OUT, op, id: 'p1' })).toMatch(/Only Vlad/);
});

test('Vlad is asked what to return while Other spending waits, with what is left of each', () => {
  data.expenses[0].returns = [{ payout_id: 'p1', amount_eur: 5 }];
  const why = refused('propose_payout', { ...OUT, returns: undefined }, byVlad);
  expect(why).toContain('e1');
  expect(why).toContain('Bogdan · Proxy server · €13.00 left');
  data.expenses = [data.expenses[1]];
  expect(made('propose_payout', { ...OUT, returns: undefined }, byVlad)).toBeDefined();
});

test('a payout card says what it returns, what goes on waiting, and who gets what', () => {
  const c = made('propose_payout', OUT, byVlad);
  expect(cardText(c, data)).toMatchObject({ title: 'New payout', button: 'Save payout' });
  expect(lines(c)).toEqual([
    'Platform: G2G', 'Amount: €300.00', 'Date: 31 Dec 2026', 'Returned: Max · Bot subscription €24.00', 'Not returned: Bogdan · Proxy server €18.00',
    'Vlad gets: €138.00', 'Max gets: €93.00', 'Bogdan gets: €69.00',
  ]);
  expect(lines(made('propose_payout', { ...OUT, returns: [{ id: 'e1', amount_eur: 10 }] }, byVlad))).toEqual(expect.arrayContaining([
    'Returned: Max · Bot subscription €24.00, Bogdan · Proxy server €10.00', 'Not returned: Bogdan · Proxy server €8.00', 'Bogdan gets: €76.50',
  ]));
  // Without a sum of its own, all that is left of it goes back.
  expect(lines(made('propose_payout', { ...OUT, returns: [{ id: 'e1' }] }, byVlad)).join()).not.toContain('Not returned');
});

test('a payout that cannot be is refused in the words of the form; more than the platform holds is only pointed out', () => {
  expect(refused('propose_payout', { ...OUT, amount_eur: 20 }, byVlad)).toContain('Subscriptions and services waiting (€24.00)');
  expect(refused('propose_payout', { ...OUT, returns: [{ id: 'e1', amount_eur: 19 }] }, byVlad)).toContain("more than the €18.00 left");
  expect(refused('propose_payout', { ...OUT, returns: [{ id: 'e2' }] }, byVlad)).toContain('e2');
  expect(refused('propose_payout', { ...OUT, returns: 'e1' }, byVlad)).toContain('returns');
  expect(made('propose_payout', { ...OUT, amount_eur: 500 }, byVlad).warning).toBe("That's more than the €421.00 on G2G now.");
});

test('an edited payout shows what becomes different, a deleted one what waits again', () => {
  data.expenses[1].payout_id = 'p1';
  expect(lines(made('propose_payout', { op: 'edit', id: 'p1', amount_eur: 124 }, byVlad))).toEqual(['Amount: €100.00 → €124.00', 'Vlad gets: €38.00 → €50.00', 'Max gets: €43.00 → €49.00', 'Bogdan gets: €19.00 → €25.00']);
  expect(lines(made('propose_payout', { op: 'delete', id: 'p1' }, byVlad))).toEqual(['Platform: G2G', 'Amount: €100.00', 'Date: 20 Dec 2026', 'Waits again: Max · Bot subscription €24.00']);
  expect(refused('propose_payout', { op: 'edit', id: 'p1', amount_eur: 100 }, byVlad)).toContain('Nothing changes');
});

test('a saved payout card keeps saying what it said, though the expenses are returned now', async () => {
  card = made('propose_payout', OUT, byVlad);
  const said = lines(card);
  await saveCard(card, ctx(), set);
  expect(api.savePayout).toHaveBeenCalledWith({ date: '2026-12-31', amount_eur: 300, note: '', platform: 'g2g', returns: [] });
  data = { ...data, expenses: data.expenses.map((x) => (x.id === 'e2' ? { ...x, payout_id: 'new' } : x)) };
  expect(card.state).toBe('saved');
  expect(lines(card)).toEqual(said);
});

test('when the expenses changed while a payout card waited, it shows the new split and asks for another press', async () => {
  card = made('propose_payout', OUT, byVlad);
  data = { ...data, expenses: [...data.expenses, expense({ id: 'e5', kind: 'sub', note: 'Second bot', amount_eur: 40, paid_by: V })] };
  await saveCard(card, ctx(), set);
  expect(api.savePayout).not.toHaveBeenCalled();
  expect(card).toMatchObject({ state: 'open', error: 'What this payout does has changed in the meantime. Look at it again, and press once more.' });
  expect(lines(card).join()).toContain('Second bot €40.00');
  await saveCard(card, ctx(), set);
  expect(api.savePayout).toHaveBeenCalledTimes(1);
});

test('anyone can ask what a payout would give, and nothing is made', () => {
  const a = READ.preview_payout({ platform: 'g2g', amount_eur: 300 }, env({ data }));
  expect(a.card).toBeUndefined();
  expect(JSON.parse(a.content)).toMatchObject({
    gets_eur: { Vlad: 138, Max: 93, Bogdan: 69 }, returned_by_itself: ['Max · Bot subscription €24.00'], left_on_platform_eur: 121,
    other_spending_waiting: [{ id: 'e1', paid_by: 'Bogdan', what: 'Proxy server', left_eur: 18 }],
  });
  expect(a.table).toMatchObject({ title: 'Payout preview', about: 'G2G · 31 Dec 2026', figures: [{ label: 'Withdrawn', value: '€300.00' }, { label: 'Returned', value: '€24.00' }, { label: 'Left on G2G', value: '€121.00' }] });
  expect(a.table!.parts[0].rows).toEqual([['Vlad', '€138.00', '€0.00', '€138.00'], ['Max', '€69.00', '€24.00', '€93.00'], ['Bogdan', '€69.00', '€0.00', '€69.00']]);
  expect(READ.preview_payout({ platform: 'g2g', amount_eur: 5 }, env({ data }))).toMatchObject({ isError: true });
});
