import { expect, test } from 'vitest';
import { avgPricePerGold, currentPeriod, earn, farmTotals, g2g, invested, payoutBreakdown, payoutSplit, sharesOf, withdrawalFee } from './money';
import type { Deal, Expense, FarmEntry, Payout, SharePeriod } from './types';

const V = 'id-vlad', M = 'id-max', B = 'id-bogdan';
const p1: SharePeriod = { id: 'p1', starts_on: '2026-01-01', parts: { [V]: 50, [M]: 25, [B]: 25 } };
const p2: SharePeriod = { id: 'p2', starts_on: '2026-12-10', parts: { [V]: 40, [M]: 30, [B]: 30 } };

let n = 0;
const deal = (date: string, qty: number, amt: number, status: Deal['status'] = 'done'): Deal => ({
  id: 'd' + n++, bot_id: 'pvp', occurred_at: `${date}T10:00:00Z`, gold_qty: qty, amount_eur: amt,
  status, source: 'manual', created_by: V,
});
const exp = (date: string, amt: number, paid_by = M, payout_id: string | null = null): Expense => ({
  id: 'x' + n++, date, amount_eur: amt, kind: 'sub', note: '', paid_by, payout_id, created_by: M,
});
const payout = (date: string, amt: number): Payout => ({ id: 'po' + n++, date, amount_eur: amt, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V });
const entry = (bot: string, date: string, gph: number, hrs: number): FarmEntry => ({
  id: 'f' + n++, bot_id: bot, date, gold_per_hour: gph, hours: hrs, note: '', created_by: M, updated_by: null,
});

test('earn is gold per hour times hours', () => {
  expect(earn({ gold_per_hour: 10.5, hours: 12 })).toBe(126);
});

test('farmTotals sums entries on or after a date, optionally for one bot', () => {
  const rows = [entry('pvp', '2026-12-09', 10, 10), entry('pvp', '2026-12-10', 10, 2), entry('pve', '2026-12-11', 3, 5)];
  expect(farmTotals(rows, '2026-12-10')).toEqual({ gold: 35, hours: 7 });
  expect(farmTotals(rows, '2026-12-10', 'pve')).toEqual({ gold: 15, hours: 5 });
});

test('avgPricePerGold uses deals of the last 30 days with gold', () => {
  const today = '2026-12-16';
  const deals = [deal('2026-12-15', 100, 11), deal('2026-12-01', 50, 5), deal('2026-11-01', 1000, 1)];
  expect(avgPricePerGold(deals, today)).toBeCloseTo(16 / 150, 10);
  expect(avgPricePerGold([], today)).toBe(0);
});

test('currentPeriod is the latest period that has started', () => {
  expect(currentPeriod([p1, p2], '2026-12-09').id).toBe('p1');
  expect(currentPeriod([p2, p1], '2026-12-10').id).toBe('p2');
});

test('the G2G balance is completed deals minus payouts', () => {
  const deals = [deal('2026-12-12', 0, 400), deal('2026-12-13', 0, 99, 'in_progress')];
  expect(g2g(deals, [payout('2026-12-17', 300)])).toEqual({ income: 400, paidOut: 300, balance: 100 });
});

test('invested sums unreturned expenses by who paid', () => {
  const r = invested([exp('2026-12-12', 20), exp('2026-12-14', 10, B), exp('2026-12-15', 7, M, 'po1')]);
  expect(r).toEqual({ [M]: 20, [B]: 10 });
});

test('nothing on G2G and an investment: shares are zero, never negative', () => {
  expect(sharesOf(0, p1)).toEqual({ [V]: 0, [M]: 0, [B]: 0 });
  expect(invested([exp('2026-12-12', 5)])).toEqual({ [M]: 5 });
});

test('the spec example: €400 on G2G is split 200/100/100', () => {
  expect(sharesOf(400, p1)).toEqual({ [V]: 200, [M]: 100, [B]: 100 });
});

test("a payout of 300 returning Max's 20 splits 280 as 140/70/70", () => {
  expect(payoutSplit(300, [exp('2026-12-12', 20)], p1)).toEqual({ back: { [M]: 20 }, rest: 280, parts: { [V]: 140, [M]: 70, [B]: 70 } });
});

test('two returned expenses of one partner come back as one sum', () => {
  expect(payoutSplit(100, [exp('2026-12-12', 20), exp('2026-12-13', 5)], p1).back).toEqual({ [M]: 25 });
});

test("after that payout the spec example shows 50/25/25 and Bogdan's +10", () => {
  const { balance } = g2g([deal('2026-12-12', 0, 400)], [payout('2026-12-17', 300)]);
  expect(sharesOf(balance, p1)).toEqual({ [V]: 50, [M]: 25, [B]: 25 });
  expect(invested([exp('2026-12-12', 20, M, 'po1'), exp('2026-12-14', 10, B)])).toEqual({ [B]: 10 });
});

test('shares are rounded to cents and add up to the amount exactly', () => {
  expect(sharesOf(280.1, p1)).toEqual({ [V]: 140.05, [M]: 70.03, [B]: 70.02 });
  expect(sharesOf(100.4, p1)).toEqual({ [V]: 50.2, [M]: 25.1, [B]: 25.1 });
});

test('the G2G withdrawal fee is a percentage plus a fixed amount, and an empty part counts as nothing', () => {
  expect(withdrawalFee(300, 2.99, 2.99)).toBe(11.96);
  expect(withdrawalFee(300, 2.99, null)).toBe(8.97);
  expect(withdrawalFee(300, null, 2.99)).toBe(2.99);
  expect(withdrawalFee(300, null, null)).toBe(0);
});

test('a payout breaks down into what each partner gets after the G2G fee', () => {
  const p: Payout = { id: 'po9', date: '2026-12-17', amount_eur: 300, fee_pct: 2.99, fee_fixed_eur: 2.99, note: '', created_by: V };
  const r = payoutBreakdown(p, [exp('2026-12-12', 20, M, 'po9'), exp('2026-12-13', 10, B)], [p1]);
  expect(r).toMatchObject({ fee: 11.96, received: 288.04, rule: '2.99% + €2.99', back: { [M]: 20 }, parts: { [V]: 134.02, [M]: 67.01, [B]: 67.01 } });
  expect(r.total).toEqual({ [V]: 134.02, [M]: 87.01, [B]: 67.01 });
  expect(r.returned.map((x) => x.amount_eur)).toEqual([20]);
});
