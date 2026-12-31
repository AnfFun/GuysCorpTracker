import { expect, test } from 'vitest';
import { env, payout, world } from '../test/assistant';
import { PROPOSE } from './propose';
import { READ } from './read';
import type { Table } from './types';

const table = (name: string, input: object = {}, over = {}): Table | undefined => {
  const a = READ[name](input, env(over));
  if (a.isError) throw new Error(a.content);
  return a.table;
};
const DEC = { from: '2026-12-01', to: '2026-12-31' };
const figures = (t?: Table) => Object.fromEntries(t!.figures.map((f) => [f.label, f.value]));
const heads = (t: Table | undefined, part = 0) => t!.parts[part].head.map((h) => h.label);

test('deals come as a table with what they add up to', () => {
  const t = table('list_deals', DEC);
  expect(t).toMatchObject({ title: 'Deals', about: 'Dec 2026' });
  expect(figures(t)).toEqual({ Deals: '2', Gold: '350 g', Amount: '€35.50', 'Your share': '€8.88' });
  expect(heads(t)).toEqual(['Date', 'Bot', 'Platform', 'Gold', 'Amount', 'Your share']);
  expect(t!.parts[0].rows).toEqual([
    ['30 Dec 2026', 'EU-PVP-Alliance', 'G2G', '200 g', '€21.00', '€5.25'],
    ['29 Dec 2026', 'EU-PVE-Alliance', 'Eldorado', '150 g', '€14.50', '€3.63'],
  ]);
  expect(t!.parts[0].foot).toEqual(['Total', '', '', '350 g', '€35.50', '€8.88']);
  // The chat is narrow: only these fit there.
  expect(t!.parts[0].head.filter((h) => h.brief).map((h) => h.label)).toEqual(['Date', 'Bot', 'Amount']);
});

test('what was looked for stands under the title', () => {
  expect(table('list_deals', { bot: 'eu-pve-alliance', platform: 'eldorado' })!.about).toBe('All time · EU-PVE-Alliance · Eldorado');
  expect(table('list_deals', { from: '2026-12-29', to: '2026-12-30' })!.about).toBe('29 Dec 2026 – 30 Dec 2026');
  expect(table('list_deals', { from: '2026-12-30', to: '2026-12-30' })!.about).toBe('30 Dec 2026');
  expect(table('list_expenses', { kind: 'sub', paid_by: 'max' })!.about).toBe('All time · Subscription · Max');
});

test('a long list is whole in the table, though Claude gets only its beginning', () => {
  const data = world();
  data.deals = Array.from({ length: 60 }, (_, i) => ({ ...data.deals[0], id: `x${i}` }));
  expect(table('list_deals', {}, { data })!.parts[0].rows).toHaveLength(60);
});

test('a deal in progress is marked', () => {
  const data = world();
  data.deals[0].status = 'in_progress';
  expect(table('list_deals', DEC, { data })!.parts[0].rows[0][2]).toBe('G2G, in progress');
});

test('nothing found makes no table', () => {
  expect(table('list_deals', { from: '2025-01-01', to: '2025-01-31' })).toBeUndefined();
  expect(table('list_expenses', { from: '2025-01-01', to: '2025-01-31' })).toBeUndefined();
  expect(table('list_payouts', { platform: 'eldorado' })).toBeUndefined();
  expect(table('list_bookings', {}, { data: { ...world(), bookings: [] }, power: null })).toBeUndefined();
  expect(table('find_free_time', { from: '2027-01-01', to: '2027-01-01', minutes: 1440 })).toBeUndefined();
  expect(table('summarize_period', { from: '2025-01-01', to: '2025-01-31' })).toBeUndefined();
});

test('expenses say who paid and what is still to return', () => {
  const t = table('list_expenses', DEC);
  expect(figures(t)).toEqual({ Expenses: '2', Total: '€42.00' });
  expect(heads(t)).toEqual(['Date', 'What', 'Paid by', 'Amount', 'Status']);
  expect(t!.parts[0].rows[0]).toEqual(['27 Dec 2026', 'Proxy server', 'Bogdan', '€18.00', 'Waiting']);
  expect(t!.parts[0].foot).toEqual(['Total', '', '', '€42.00', '']);
});

test('payouts say what each partner got; a note has its column only when there is one', () => {
  const t = table('list_payouts');
  expect(figures(t)).toEqual({ Payouts: '1', Total: '€100.00' });
  expect(heads(t)).toEqual(['Date', 'Platform', 'Amount', 'Vlad', 'Max', 'Bogdan']);
  expect(t!.parts[0].rows).toEqual([['20 Dec 2026', 'G2G', '€100.00', '€50.00', '€25.00', '€25.00']]);
  expect(t!.parts[0].foot).toEqual(['Total', '', '€100.00', '€50.00', '€25.00', '€25.00']);
  const data = world();
  data.payouts.push(payout({ id: 'p2', date: '2026-12-21', amount_eur: 10, note: 'For the holidays' }));
  data.expenses[1].payout_id = 'p2';
  const two = table('list_payouts', {}, { data });
  expect(heads(two).slice(-2)).toEqual(['Returned', 'Note']);
  expect(two!.parts[0].rows[0].slice(-2)).toEqual(['Max: Bot subscription €24.00', 'For the holidays']);
  expect(two!.parts[0].rows[1].slice(-2)).toEqual(['', '']);
  expect(two!.parts[0].foot).toHaveLength(8);
});

test('the balance: the platforms, each partner, and what is to be returned', () => {
  const t = table('get_overview');
  expect(t!.title).toBe('Balance');
  expect(figures(t)).toEqual({ 'On platforms': '€435.50', G2G: '€421.00', Eldorado: '€14.50' });
  expect(heads(t)).toEqual(['Partner', 'Share', 'Share now', 'Invested']);
  expect(t!.parts[0].rows.map((r) => r.slice(0, 2))).toEqual([['Vlad', '50%'], ['Max', '25%'], ['Bogdan', '25%']]);
  expect(t!.parts.map((p) => p.caption)).toEqual(['Partners', 'Returned by the next payout', 'Other spending to return']);
  expect(t!.parts[1].rows).toEqual([['5 Dec 2026', 'Bot subscription', 'Max', '€24.00']]);
  expect(t!.parts[2].foot).toEqual(['Total', '', '', '€18.00']);
});

test('a period in short, with everything it was added up from', () => {
  const t = table('summarize_period', DEC);
  expect(t).toMatchObject({ title: 'Summary', about: 'Dec 2026' });
  expect(figures(t)).toEqual({ Income: '€35.50', Expenses: '€42.00', 'Paid out': '€100.00', Deals: '2', Gold: '350 g' });
  expect(t!.parts.map((p) => [p.caption, p.rows.length])).toEqual([['Deals', 2], ['Expenses', 2], ['Payouts', 1]]);
});

test('two periods stand side by side, with what each was added up from', () => {
  const t = table('summarize_period', { ...DEC, compare_from: '2026-11-01', compare_to: '2026-11-30' });
  expect(t!.about).toBe('Dec 2026 · Nov 2026');
  expect(t!.figures).toEqual([]);
  expect(heads(t)).toEqual(['', 'Dec 2026', 'Nov 2026', 'Difference']);
  expect(t!.parts[0].rows).toEqual([
    ['Income', '€35.50', '€500.00', '-€464.50'], ['Expenses', '€42.00', '€0.00', '+€42.00'], ['Paid out', '€100.00', '€0.00', '+€100.00'],
    ['Deals', '2', '1', '+1'], ['Gold', '350 g', '1\u2009000 g', '-650 g'],
  ]);
  expect(t!.parts.slice(1).map((p) => p.caption)).toEqual(['Deals, Dec 2026', 'Expenses, Dec 2026', 'Payouts, Dec 2026', 'Deals, Nov 2026']);
});

test('the computer: bookings and power cuts in one order', () => {
  const t = table('list_bookings');
  expect(t).toMatchObject({ title: 'Computer', about: '31 Dec 2026 – 10 Jan 2027' });
  expect(figures(t)).toEqual({ Bookings: '3', Booked: '10 h', 'Power cuts': '1' });
  expect(t!.parts[0].rows).toEqual([
    ['Fri 1 Jan', '14:00–16:00', 'Power cut', '2 h'], ['Fri 1 Jan', '18:00–21:00', 'Vlad', '3 h'], ['Sat 2 Jan', '10:00–14:00', 'Bogdan', '4 h'], ['Sun 3 Jan', '12:00–15:00', 'Max', '3 h'],
  ]);
});

test('free time says when it ends if that is another day', () => {
  const t = table('find_free_time', { from: '2026-12-31', to: '2027-01-01', minutes: 60 });
  expect(t).toMatchObject({ title: 'Free time', about: '31 Dec 2026 – 1 Jan 2027 · from 1 h' });
  expect(t!.parts[0].rows).toEqual([
    ['Thu 31 Dec', '18:30–14:00, Fri 1 Jan', '19 h 30 min'], ['Fri 1 Jan', '16:00–18:00', '2 h'], ['Fri 1 Jan', '21:00–00:00', '3 h'],
  ]);
});

test('every row and foot is as wide as its head, and something of each table is shown in the chat', () => {
  const asked: [string, object][] = [['get_overview', {}], ['list_messages', {}], ['summarize_period', DEC], ['list_deals', {}], ['list_expenses', {}], ['list_payouts', {}], ['preview_payout', { platform: 'g2g', amount_eur: 300 }], ['list_bookings', {}], ['find_free_time', { from: '2027-01-01', to: '2027-01-02', minutes: 60 }]];
  expect(asked.map(([n]) => n).sort()).toEqual(Object.keys(READ).sort());
  for (const [name, input] of asked) {
    for (const p of table(name, input, name === 'list_messages' ? { notes: [{ id: 'n', from_id: 'x', to_id: 'y', body: 'z', created_at: '2026-12-31T10:00:00Z', read_at: null }] } : {})!.parts) {
      expect(p.head.some((h) => h.brief)).toBe(true);
      for (const r of [...p.rows, ...(p.foot ? [p.foot] : [])]) expect(r).toHaveLength(p.head.length);
    }
  }
});

test('a card brings no table', () => {
  expect(PROPOSE.propose_deal({ op: 'add', bot: 'EU-PVE-Alliance', platform: 'eldorado', gold: 300, amount_eur: 33 }, env()).table).toBeUndefined();
});

test('a row that is a record on the Deals page leads to it', () => {
  const to = (name: string, input: object = {}) => table(name, input)!.parts.map((p) => p.to);
  expect(to('list_deals', DEC)).toEqual([['/deals?at=d2', '/deals?at=d1']]);
  expect(to('list_expenses', DEC)).toEqual([['/deals?at=e1', '/deals?at=e2']]);
  expect(to('list_payouts')).toEqual([['/deals?at=p1']]);
  // The partners are no records; what is to be returned is.
  expect(to('get_overview')).toEqual([undefined, ['/deals?at=e2'], ['/deals?at=e1']]);
  expect(to('summarize_period', DEC)).toEqual([['/deals?at=d2', '/deals?at=d1'], ['/deals?at=e1', '/deals?at=e2'], ['/deals?at=p1']]);
  expect(to('list_bookings')).toEqual([undefined]);
});

test('a table of picked out records says which they are, and holds only them', () => {
  expect(table('list_deals', { limit: 2 })).toMatchObject({ about: 'All time · latest 2', parts: [{ foot: ['Total', '', '', '350 g', '€35.50', '€8.88'] }] });
  expect(table('list_deals', { ...DEC, sort: 'largest', limit: 1 })!.about).toBe('Dec 2026 · largest 1');
  expect(table('list_expenses', { sort: 'oldest', limit: 1 })!.about).toBe('All time · first 1');
  expect(table('list_deals', { sort: 'largest' })!.about).toBe('All time · largest first');
  expect(table('list_deals', { ids: ['d1'] })!.about).toBe('All time · picked out');
  // More asked for than there is: they are simply all.
  expect(table('list_deals', { limit: 50 })!.about).toBe('All time');
});
