import { beforeEach, expect, test } from 'vitest';
import { deal, expense, world } from '../test/assistant';
import { PVE, max } from '../test/fixtures';
import { lastWeek, markSeen, unseen } from './seen';
import { weekMessage, weekSummary } from './week';

beforeEach(() => localStorage.clear());

test('the week is Monday to Sunday, the last whole one', () => {
  expect(lastWeek('2026-12-31')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  expect(lastWeek('2027-01-03')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  expect(lastWeek('2027-01-04')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
});

test('a summary is new until it is seen, for each partner on their own, and again on Monday', () => {
  expect(unseen('m', '2026-12-31')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  markSeen('m', '2026-12-31');
  expect(unseen('m', '2026-12-31')).toBeNull();
  expect(unseen('m', '2027-01-03')).toBeNull();
  expect(unseen('v', '2026-12-31')).not.toBeNull();
  expect(unseen('m', '2027-01-04')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
});

const monday = '2027-01-04';

test('the summary stands beside the week before, with the parts it is made of', () => {
  const data = world();
  data.deals.push(deal({ id: 'w', bot_id: PVE, occurred_at: '2026-12-22T10:00:00Z', gold_qty: 100, amount_eur: 10 }));
  const { table, facts } = weekSummary(data, max, monday);
  expect(table).toMatchObject({ title: 'Last week', about: '28 Dec 2026 – 3 Jan 2027' });
  expect(table.figures.map((f) => [f.label, f.value])).toEqual([['Income', '€35.50'], ['Your part', '€8.88'], ['Your share now', '€129.38']]);
  expect(table.parts[0].head.map((h) => h.label)).toEqual(['', 'Last week', 'Week before', 'Difference']);
  expect(table.parts[0].rows).toEqual([['Income', '€35.50', '€10.00', '+€25.50'], ['Expenses', '€0.00', '€18.00', '-€18.00'], ['Paid out', '€0.00', '€0.00', '€0.00'], ['Deals', '2', '1', '+1'], ['Gold', '350 g', '100 g', '+250 g']]);
  expect(table.parts.map((p) => p.caption)).toEqual([undefined, 'Where it came from', 'Waits to be returned', 'Deals']);
  expect(table.parts[1].rows).toEqual([['EU-PVP-Alliance', '1', '€21.00'], ['EU-PVE-Alliance', '1', '€14.50'], ['G2G', '1', '€21.00'], ['Eldorado', '1', '€14.50']]);
  expect(table.parts[2].rows.map((r) => r[1])).toEqual(['Bot subscription', 'Proxy server']);
  for (const p of table.parts) for (const r of [...p.rows, ...(p.foot ? [p.foot] : [])]) expect(r).toHaveLength(p.head.length);
  expect(facts).toMatchObject({
    last_week: { from: '2026-12-28', to: '2027-01-03', income_eur: 35.5, deals: 2 }, week_before: { income_eur: 10 }, difference: { income_eur: 25.5 },
    by_bot_eur: { 'EU-PVP-Alliance': 21, 'EU-PVE-Alliance': 14.5 }, by_platform_eur: { G2G: 21, Eldorado: 14.5 }, your_part_eur: 8.88, your_share_now_eur: 129.38,
    waits_to_be_returned: [{ what: 'Bot subscription', paid_by: 'Max', left_eur: 24 }, { what: 'Proxy server', paid_by: 'Bogdan', left_eur: 18 }],
  });
});

test('a week without a deal has a summary too', () => {
  const data = { ...world(), deals: [], payouts: [], expenses: [expense({ id: 'x', payout_id: 'p', kind: 'sub' })] };
  const { table, facts } = weekSummary(data, max, monday);
  expect(table.parts).toHaveLength(1);
  expect(table.parts[0].rows[0]).toEqual(['Income', '€0.00', '€0.00', '€0.00']);
  expect(facts).toMatchObject({ last_week: { income_eur: 0, deals: 0 }, waits_to_be_returned: [] });
});

test('the message says that the site asks, and carries the figures', () => {
  const m = weekMessage({ last_week: { income_eur: 35.5 } });
  expect(m).toContain('надіслав сайт');
  expect(m).toContain('"income_eur":35.5');
});
