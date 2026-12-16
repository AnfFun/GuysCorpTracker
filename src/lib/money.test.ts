import { expect, test } from 'vitest';
import { avgPricePerGold, currentPeriod, earn, farmTotals, partnerProfit, totals } from './money';
import type { Deal, Expense, FarmEntry, SharePeriod } from './types';

const V = 'id-vlad', M = 'id-max', B = 'id-bogdan';
const p1: SharePeriod = { id: 'p1', starts_on: '2026-01-01', parts: { [V]: 50, [M]: 25, [B]: 25 } };
const p2: SharePeriod = { id: 'p2', starts_on: '2026-12-10', parts: { [V]: 40, [M]: 30, [B]: 30 } };

let n = 0;
const deal = (date: string, qty: number, amt: number, status: Deal['status'] = 'done'): Deal => ({
  id: 'd' + n++, bot_id: 'pvp', occurred_at: `${date}T10:00:00Z`, gold_qty: qty, amount_eur: amt,
  status, source: 'manual', created_by: V,
});
const exp = (date: string, amt: number): Expense => ({
  id: 'x' + n++, date, amount_eur: amt, kind: 'sub', note: '', paid_by: M, payout_id: null, created_by: M,
});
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

test('totals count completed deals only', () => {
  const deals = [deal('2026-12-12', 100, 11), deal('2026-12-13', 60, 6.8), deal('2026-12-14', 10, 99, 'in_progress')];
  const t = totals(deals, [exp('2026-12-12', 5), exp('2026-12-13', 5)]);
  expect(t.income).toBeCloseTo(17.8, 10);
  expect(t.expenses).toBe(10);
  expect(t.profit).toBeCloseTo(7.8, 10);
});

test('partnerProfit splits one deal 50/25/25', () => {
  const r = partnerProfit([deal('2026-12-12', 100, 11)], [], [p1]);
  expect(r[V]).toBeCloseTo(5.5, 10);
  expect(r[M]).toBeCloseTo(2.75, 10);
  expect(r[B]).toBeCloseTo(2.75, 10);
});

test('partnerProfit takes expenses off the top', () => {
  const r = partnerProfit([deal('2026-12-12', 100, 11), deal('2026-12-13', 60, 6.8)], [exp('2026-12-12', 5), exp('2026-12-13', 5)], [p1]);
  expect(r[V]).toBeCloseTo(3.9, 10);
  expect(r[M]).toBeCloseTo(1.95, 10);
  expect(r[B]).toBeCloseTo(1.95, 10);
});

test('partnerProfit splits each share period by its own percentages', () => {
  const deals = [deal('2026-12-05', 400, 45), deal('2026-12-12', 100, 10)];
  const r = partnerProfit(deals, [exp('2026-12-06', 5)], [p2, p1]);
  expect(r[V]).toBeCloseTo(24, 10);
  expect(r[M]).toBeCloseTo(13, 10);
  expect(r[B]).toBeCloseTo(13, 10);
});

test('partnerProfit assigns a deal by its Kyiv date', () => {
  const late: Deal = { ...deal('2026-12-09', 10, 10), occurred_at: '2026-12-09T22:30:00Z' };
  expect(partnerProfit([late], [], [p1, p2])[V]).toBeCloseTo(4, 10);
});

test('currentPeriod is the latest period that has started', () => {
  expect(currentPeriod([p1, p2], '2026-12-09').id).toBe('p1');
  expect(currentPeriod([p2, p1], '2026-12-10').id).toBe('p2');
});
