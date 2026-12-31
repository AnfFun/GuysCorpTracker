import { expect, test } from 'vitest';
import { TOOLS } from '../../worker/tools';
import { dealTotals, myShareNow } from '../lib/figures';
import { env, world } from '../test/assistant';
import { M, vlad } from '../test/fixtures';
import { PROPOSE } from './propose';
import { READ } from './read';
import { runTool } from './run';

const read = (name: string, input: object = {}, over = {}) => {
  const a = READ[name](input, env(over));
  if (a.isError) throw new Error(a.content);
  return JSON.parse(a.content);
};

test('every tool the Worker offers has code here, and no other', () => {
  expect(Object.keys({ ...READ, ...PROPOSE }).sort()).toEqual(TOOLS.map((t) => t.name).sort());
});

test('the overview has the balances and shares the pages show', () => {
  const o = read('get_overview');
  expect(o.asking).toEqual({ name: 'Max', owner: false });
  expect(o.bots).toEqual(['EU-PVP-Alliance', 'EU-PVE-Alliance']);
  expect(o.shares_pct).toEqual({ Vlad: 50, Max: 25, Bogdan: 25 });
  // 535.50 of deals, 100 paid out from G2G.
  expect(o.on_platforms_eur).toEqual({ G2G: 421, Eldorado: 14.5, total: 435.5 });
  expect(o.share_now_eur.Max).toBe(myShareNow(world(), M, '2026-12-31'));
  expect(o.other_spending_to_return).toEqual([{ id: 'e1', date: '2026-12-27', paid_by: 'Bogdan', what: 'Proxy server', left_eur: 18 }]);
  expect(o.returned_by_the_next_payout).toEqual([{ id: 'e2', date: '2026-12-05', paid_by: 'Max', what: 'Bot subscription', amount_eur: 24 }]);
  expect(o.stale).toBeUndefined();
  expect(read('get_overview', {}, { stale: true }).stale).toBe(true);
});

test('the overview says how a share is made up, so nobody is told it is a plain percentage of the total', () => {
  expect(read('get_overview').share_now_is).toMatch(/after the shared costs.*plus the shared costs/);
});

test('deals of a period come newest first with the totals of the page', () => {
  const l = read('list_deals', { from: '2026-12-01', to: '2026-12-31' });
  const t = dealTotals(world().deals.slice(0, 2), world().periods, M);
  expect(l.totals).toMatchObject({ deals: 2, gold: 350, amount_eur: 35.5, your_share_eur: t.mine, average_eur_per_gram: 0.1014 });
  expect(l.deals.map((d: { id: string }) => d.id)).toEqual(['d2', 'd1']);
  expect(l.deals[0]).toEqual({ id: 'd2', date: '2026-12-30', bot: 'EU-PVP-Alliance', platform: 'G2G', gold: 200, amount_eur: 21, your_share_eur: 5.25 });
});

test('deals are filtered by bot and platform, and totals follow the filter', () => {
  expect(read('list_deals', { bot: 'eu-pve-alliance' }).totals.deals).toBe(1);
  expect(read('list_deals', { platform: 'eldorado' }).totals.amount_eur).toBe(14.5);
});

test('a long list is cut, says how many are left, and still counts them all', () => {
  const data = world();
  data.deals = Array.from({ length: 60 }, (_, i) => ({ ...data.deals[0], id: `x${i}`, amount_eur: 1 }));
  const l = read('list_deals', {}, { data });
  expect(l.deals).toHaveLength(50);
  expect(l.more).toBe(10);
  expect(l.totals.amount_eur).toBe(60);
});

test('expenses say what is still to return', () => {
  const data = world();
  data.expenses[0].returns = [{ payout_id: 'p1', amount_eur: 5 }];
  const l = read('list_expenses', { from: '2026-12-01', to: '2026-12-31' }, { data });
  expect(l.total_eur).toBe(42);
  expect(l.expenses).toEqual([
    { id: 'e1', date: '2026-12-27', what: 'Proxy server', kind: 'other', amount_eur: 18, paid_by: 'Bogdan', status: 'partly returned, €13.00 left' },
    { id: 'e2', date: '2026-12-05', what: 'Bot subscription', kind: 'sub', amount_eur: 24, paid_by: 'Max', status: 'waiting' },
  ]);
  expect(read('list_expenses', { paid_by: 'max' }).total_eur).toBe(24);
  data.expenses[1].payout_id = 'p1';
  expect(read('list_expenses', { kind: 'sub' }, { data }).expenses[0].status).toBe('returned');
});

test('a payout says who got what', () => {
  const l = read('list_payouts');
  expect(l.total_eur).toBe(100);
  expect(l.payouts).toEqual([{ id: 'p1', date: '2026-12-20', platform: 'G2G', amount_eur: 100, returned: [], got_eur: { Vlad: 50, Max: 25, Bogdan: 25 } }]);
});

test('bookings from today on, with the power cuts and the days they are known for', () => {
  const l = read('list_bookings');
  expect(l.bookings[0]).toEqual({ id: 'b1', who: 'Vlad', yours: false, date: '2027-01-01', from: '18:00', to: '21:00' });
  expect(l.bookings[2]).toMatchObject({ id: 'b3', yours: true });
  expect(l.power_cuts).toEqual([{ date: '2027-01-01', from: '14:00', to: '16:00' }]);
  expect(l.power_known_for).toEqual(['2026-12-31', '2027-01-01']);
  expect(read('list_bookings', {}, { power: null }).power_known_for).toEqual([]);
});

test('free time leaves out bookings, power cuts and what has passed', () => {
  const l = read('find_free_time', { from: '2026-12-31', to: '2027-01-01', minutes: 60 });
  expect(l.free).toEqual([
    { date: '2026-12-31', from: '18:30', to: '14:00', minutes: 1170, ends: '2027-01-01' },
    { date: '2027-01-01', from: '16:00', to: '18:00', minutes: 120 },
    { date: '2027-01-01', from: '21:00', to: '00:00', minutes: 180 },
  ]);
  expect(l.power_unknown_for).toBeUndefined();
});

test('free time can be asked for a part of the day, over midnight too', () => {
  expect(read('find_free_time', { from: '2027-01-01', to: '2027-01-01', minutes: 60, after: '17:00', before: '00:00' }).free)
    .toEqual([{ date: '2027-01-01', from: '17:00', to: '18:00', minutes: 60 }, { date: '2027-01-01', from: '21:00', to: '00:00', minutes: 180 }]);
  expect(read('find_free_time', { from: '2027-01-02', to: '2027-01-02', minutes: 60, after: '22:00', before: '02:00' }).free)
    .toEqual([{ date: '2027-01-02', from: '22:00', to: '02:00', minutes: 240, ends: '2027-01-03' }]);
});

test('a day the schedule is not out for is said to be unknown', () => {
  expect(read('find_free_time', { from: '2027-01-01', to: '2027-01-02', minutes: 60 }).power_unknown_for).toEqual(['2027-01-02']);
  expect(read('find_free_time', { from: '2027-01-01', to: '2027-01-01', minutes: 60 }, { power: null }).power_unknown_for).toEqual(['2027-01-01']);
});

test('free time is looked for only until the end of next week', () => {
  expect(READ.find_free_time({ from: '2027-01-11', to: '2027-01-12', minutes: 60 }, env())).toMatchObject({ isError: true, content: expect.stringContaining('2027-01-10') });
});

test('nonsense from the model is answered, not thrown', () => {
  expect(READ.list_deals({ from: '31.12' }, env())).toMatchObject({ isError: true, content: expect.stringContaining('YYYY-MM-DD') });
  expect(READ.list_deals({ bot: 'EU-PVP-Horde' }, env())).toMatchObject({ isError: true, content: expect.stringContaining('EU-PVE-Alliance') });
  expect(READ.list_deals(null, env()).isError).toBeUndefined();
  expect(runTool('drop_tables', {}, env())).toMatchObject({ isError: true });
  expect(runTool('list_deals', {}, env({ data: null as never }))).toMatchObject({ isError: true });
  expect(READ.get_overview({}, env({ me: vlad })).content).toContain('"owner":true');
});

test('the overview adds up what each partner has invested', () => {
  const data = world();
  data.expenses.push({ ...data.expenses[0], id: 'e3', amount_eur: 7.5 });
  expect(read('get_overview', {}, { data }).invested_eur).toEqual({ Vlad: 0, Max: 0, Bogdan: 25.5 });
});

test('a period in short, compared with another when asked', () => {
  const s = read('summarize_period', { from: '2026-12-01', to: '2026-12-31', compare_from: '2026-11-01', compare_to: '2026-11-30' });
  expect(s.period).toEqual({ from: '2026-12-01', to: '2026-12-31', income_eur: 35.5, expenses_eur: 42, paid_out_eur: 100, deals: 2, gold: 350 });
  expect(s.compared_with).toMatchObject({ from: '2026-11-01', income_eur: 500 });
  expect(s.difference).toEqual({ income_eur: -464.5, expenses_eur: 42, paid_out_eur: 100, deals: 1, gold: -650 });
  expect(read('summarize_period', { from: '2026-12-01' }).difference).toBeUndefined();
  expect(READ.summarize_period({ compare_from: '2026-13-01' }, env()).isError).toBe(true);
});

test('the last few, the largest or any chosen deals have totals of their own', () => {
  const ids = (l: { deals: { id: string }[] }) => l.deals.map((d) => d.id);
  const last = read('list_deals', { limit: 2 });
  expect(ids(last)).toEqual(['d2', 'd1']);
  expect(last.totals).toMatchObject({ deals: 2, amount_eur: 35.5 });
  expect(ids(read('list_deals', { sort: 'largest', limit: 1 }))).toEqual(['d0']);
  expect(ids(read('list_deals', { sort: 'smallest' }))).toEqual(['d1', 'd2', 'd0']);
  expect(ids(read('list_deals', { sort: 'oldest', limit: 1 }))).toEqual(['d0']);
  const chosen = read('list_deals', { ids: ['d0', 'd1'] });
  expect(ids(chosen)).toEqual(['d1', 'd0']);
  expect(chosen.totals.amount_eur).toBe(514.5);
  // Filters come first: the last deal on Eldorado, not the last deal if it is on Eldorado.
  expect(ids(read('list_deals', { platform: 'eldorado', limit: 1 }))).toEqual(['d1']);
});

test('expenses and payouts can be picked out the same way', () => {
  expect(read('list_expenses', { limit: 1 })).toMatchObject({ total_eur: 18, expenses: [{ id: 'e1' }] });
  expect(read('list_expenses', { sort: 'largest', limit: 1 })).toMatchObject({ total_eur: 24, expenses: [{ id: 'e2' }] });
  expect(read('list_payouts', { ids: ['p1'] }).total_eur).toBe(100);
});

test('what cannot be picked out is said', () => {
  for (const [input, word] of [[{ limit: 0 }, 'limit'], [{ limit: 1.5 }, 'limit'], [{ sort: 'best' }, 'largest'], [{ ids: ['d1', 'zzz'] }, 'zzz'], [{ ids: 'd1' }, 'ids']] as const) {
    expect(READ.list_deals(input, env())).toMatchObject({ isError: true, content: expect.stringContaining(word) });
  }
});

test('deals are also added up by bot and by platform, and have an average', () => {
  const t = read('list_deals', { from: '2026-12-01', to: '2026-12-31' }).totals;
  expect(t.average_deal_eur).toBe(17.75);
  expect(t.by_bot_eur).toEqual({ 'EU-PVP-Alliance': 21, 'EU-PVE-Alliance': 14.5 });
  expect(t.by_platform_eur).toEqual({ G2G: 21, Eldorado: 14.5 });
  expect(read('list_deals', { from: '2025-01-01', to: '2025-01-31' }).totals.average_deal_eur).toBeNull();
});
