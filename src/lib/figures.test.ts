import { expect, test } from 'vitest';
import { M, PVP, V, baseData } from '../test/fixtures';
import { dealTotals, expenseTotal, less, moneyIn, myShareNow, periodSummary } from './figures';
import type { Deal, Expense, Payout } from './types';

const deal = (p: Partial<Deal>): Deal => ({
  id: 'd', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 100, amount_eur: 10, status: 'done', source: 'manual', platform: 'g2g', created_by: null, ...p,
});
const exp = (p: Partial<Expense>): Expense => ({ id: 'x', date: '2026-12-10', amount_eur: 10, kind: 'sub', note: '', paid_by: V, payout_id: null, created_by: null, ...p });
const payout = (p: Partial<Payout>): Payout => ({ id: 'p', date: '2026-12-15', amount_eur: 10, note: '', platform: 'g2g', created_by: null, ...p });

test('my share is my percentage of what is on the platforms', () => {
  expect(myShareNow({ ...baseData(), deals: [deal({ amount_eur: 100 })] }, M, '2026-12-31')).toBe(25);
});

test('my share is never below zero', () => {
  // Nothing on the platforms, and a subscription waiting to go back to Vlad.
  const data = { ...baseData(), expenses: [exp({ amount_eur: 100, paid_by: V })] };
  expect(myShareNow(data, M, '2026-12-31')).toBe(0);
});

test('nobody signed in has no share', () => {
  expect(myShareNow({ ...baseData(), deals: [deal({ amount_eur: 100 })] }, undefined, '2026-12-31')).toBe(0);
});

test('deal totals: how many, gold, amount, my share and the price of a gram', () => {
  const t = dealTotals([deal({ gold_qty: 300, amount_eur: 33 }), deal({ gold_qty: 100, amount_eur: 11.01 })], baseData().periods, M);
  // Mine: 33 × 25% = 8.25 and 11.01 × 25% = 2.75, each split in whole cents.
  expect(t).toMatchObject({ count: 2, gold: 400, amount: 44.01, mine: 11 });
  expect(t.perGram).toBeCloseTo(0.110025, 8);
});

test('without gold there is no price of a gram, and a deal without gold does not spoil it', () => {
  expect(dealTotals([], baseData().periods, M)).toEqual({ count: 0, gold: 0, amount: 0, mine: 0, perGram: null });
  expect(dealTotals([deal({ gold_qty: 0, amount_eur: 50 }), deal({ gold_qty: 100, amount_eur: 10 })], baseData().periods, M).perGram).toBeCloseTo(0.1, 8);
});

test('income of a period leaves out deals in progress and other months', () => {
  const data = {
    ...baseData(),
    deals: [deal({ amount_eur: 33 }), deal({ amount_eur: 50, status: 'in_progress' }), deal({ amount_eur: 20, occurred_at: '2026-11-12T10:00:00Z' })],
    payouts: [payout({ amount_eur: 10 }), payout({ amount_eur: 7, date: '2026-11-15' })],
  };
  expect(moneyIn(data, { from: '2026-12-01', to: '2026-12-31' })).toEqual({ income: 33, paidOut: 10 });
});

test('expenses add up in whole cents', () => {
  expect(expenseTotal([exp({ amount_eur: 2.2 }), exp({ amount_eur: 4.4 })])).toBe(6.6);
});

test('a period in short, and how it differs from another, to the cent', () => {
  const data = {
    ...baseData(),
    deals: [deal({ amount_eur: 33.1, gold_qty: 300 }), deal({ amount_eur: 20.2, gold_qty: 100, occurred_at: '2026-11-12T10:00:00Z' })],
    expenses: [exp({ amount_eur: 6.6 })], payouts: [payout({ amount_eur: 10 })],
  };
  const dec = periodSummary(data, { from: '2026-12-01', to: '2026-12-31' }), nov = periodSummary(data, { from: '2026-11-01', to: '2026-11-30' });
  expect(dec).toEqual({ income: 33.1, expenses: 6.6, paidOut: 10, deals: 1, gold: 300 });
  // 33.1 − 20.2 is 12.900000000000002 in floating point.
  expect(less(dec, nov)).toEqual({ income: 12.9, expenses: 6.6, paidOut: 10, deals: 0, gold: 200 });
});
