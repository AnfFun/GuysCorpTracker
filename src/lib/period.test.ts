import { expect, test } from 'vitest';
import { dealStats, dealsByMonth, farmByMonth, farmStats, inRange, monthLabel, periodLabel, periodRange } from './period';
import type { Deal, FarmEntry, Payout } from './types';

const today = '2026-12-17';

test('each period kind covers the right Kyiv days', () => {
  expect(periodRange({ kind: 'all' }, today)).toEqual({ from: null, to: null });
  expect(periodRange({ kind: 'this-month' }, today)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  expect(periodRange({ kind: 'last-month' }, today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  expect(periodRange({ kind: 'last-7' }, today)).toEqual({ from: '2026-12-11', to: '2026-12-17' });
  expect(periodRange({ kind: 'month', month: '2026-02' }, today)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  expect(periodRange({ kind: 'range', from: '2026-12-05', to: '2026-12-09' }, today)).toEqual({ from: '2026-12-05', to: '2026-12-09' });
});

test('last month in January is December of the year before', () => {
  expect(periodRange({ kind: 'last-month' }, '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
});

test('a range with one end empty is open on that side', () => {
  expect(periodRange({ kind: 'range', from: '2026-12-05', to: '' }, today)).toEqual({ from: '2026-12-05', to: null });
  expect(inRange('2027-03-01', { from: '2026-12-05', to: null })).toBe(true);
  expect(inRange('2026-12-04', { from: '2026-12-05', to: null })).toBe(false);
});

test('periods have readable names', () => {
  expect(periodLabel({ kind: 'all' })).toBe('All time');
  expect(periodLabel({ kind: 'month', month: '2026-10' })).toBe('Oct 2026');
  expect(periodLabel({ kind: 'range', from: '2026-12-05', to: '2026-12-09' })).toBe('5 Dec 2026 – 9 Dec 2026');
  expect(monthLabel('2026-12')).toBe('Dec 2026');
});

const deal = (id: string, at: string, gold: number, amt: number, status: Deal['status'] = 'done'): Deal => ({
  id, bot_id: 'pvp', occurred_at: at, gold_qty: gold, amount_eur: amt, status, source: 'manual', created_by: null,
});
const payout = (id: string, date: string, amt: number): Payout => ({ id, date, amount_eur: amt, note: '', created_by: null });

test('deals by month: count, gold, euros and payouts, newest month first, by Kyiv date', () => {
  const rows = dealsByMonth(
    [deal('a', '2026-12-02T10:00:00Z', 1000, 100), deal('b', '2026-12-10T10:00:00Z', 1000, 120), deal('c', '2026-11-30T22:30:00Z', 500, 50), deal('d', '2026-12-11T10:00:00Z', 9, 9, 'in_progress')],
    [payout('p', '2026-12-15', 150)],
  );
  expect(rows).toEqual([
    { month: '2026-12', deals: 3, gold: 2500, earned: 270, paidOut: 150 },
  ]);
});

test('deals by month keeps months that only have payouts', () => {
  const rows = dealsByMonth([deal('a', '2026-11-02T10:00:00Z', 100, 10)], [payout('p', '2026-12-01', 5)]);
  expect(rows.map((r) => r.month)).toEqual(['2026-12', '2026-11']);
  expect(rows[0]).toEqual({ month: '2026-12', deals: 0, gold: 0, earned: 0, paidOut: 5 });
});

const entry = (date: string, gph: number, hrs: number): FarmEntry => ({ id: date + gph, bot_id: 'pvp', date, gold_per_hour: gph, hours: hrs, note: '', created_by: null, updated_by: null });

test('farm by month: gold, hours and gold per hour, newest month first', () => {
  const rows = farmByMonth([entry('2026-12-01', 100, 10), entry('2026-12-02', 50, 10), entry('2026-11-30', 10, 5)]);
  expect(rows).toEqual([
    { month: '2026-12', gold: 1500, hours: 20, gph: 75 },
    { month: '2026-11', gold: 50, hours: 5, gph: 10 },
  ]);
});

test('deal stats for a period: earned, gold sold and deal count', () => {
  const deals = [deal('a', '2026-12-02T10:00:00Z', 1000, 100), deal('b', '2026-11-10T10:00:00Z', 1000, 120)];
  expect(dealStats(deals, { from: '2026-11-01', to: '2026-11-30' }, today)).toEqual({ earned: 120, gold: 1000, deals: 1, days: 30, perDay: 4 });
  expect(dealStats(deals, { from: null, to: null }, today)).toMatchObject({ earned: 220, gold: 2000, deals: 2 });
});

test("per day counts the period's days up to today: the month so far, all time from the first deal", () => {
  const deals = [deal('a', '2026-12-02T10:00:00Z', 1000, 102), deal('b', '2026-11-10T10:00:00Z', 1000, 120)];
  expect(dealStats(deals, { from: '2026-12-01', to: '2026-12-31' }, today)).toMatchObject({ days: 17, perDay: 6 });
  expect(dealStats(deals, { from: null, to: null }, today)).toMatchObject({ days: 38 }); // 10 Nov – 17 Dec
  expect(dealStats(deals, { from: null, to: null }, today).perDay).toBeCloseTo(222 / 38);
  expect(dealStats(deals, { from: '2026-11-20', to: null }, today)).toMatchObject({ days: 28, perDay: 102 / 28 });
});

test('per day is 0 for a period that has not started, or is open at the start and has no deals', () => {
  const deals = [deal('a', '2026-12-02T10:00:00Z', 1000, 100)];
  expect(dealStats(deals, { from: '2027-01-01', to: '2027-01-31' }, today)).toMatchObject({ days: 0, perDay: 0 });
  expect(dealStats(deals, { from: null, to: '2026-11-30' }, today)).toMatchObject({ days: 0, perDay: 0 });
});

test('farm stats for a period: gold, hours, gold per hour, and per bot', () => {
  const rows = [entry('2026-12-01', 100, 10), { ...entry('2026-12-02', 50, 10), bot_id: 'pve' }, entry('2026-11-30', 10, 5)];
  expect(farmStats(rows, { from: '2026-12-01', to: '2026-12-31' })).toEqual({
    gold: 1500, hours: 20, gph: 75, bots: { pvp: { gold: 1000, hours: 10 }, pve: { gold: 500, hours: 10 } },
  });
});

test('a month adds money in whole cents: payouts of 0.10 and 0.20 make 0.30, not 0.30000000000000004', () => {
  const [row] = dealsByMonth([deal('a', '2026-12-02T10:00:00Z', 1, 0.1), deal('b', '2026-12-03T10:00:00Z', 1, 0.2)], [payout('p', '2026-12-01', 0.1), payout('q', '2026-12-05', 0.2)]);
  expect(row.earned).toBe(0.3);
  expect(row.paidOut).toBe(0.3);
});
