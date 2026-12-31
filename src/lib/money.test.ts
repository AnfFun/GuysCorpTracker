import { expect, test } from 'vitest';
import { balanceShares, currentPeriod, dealShare, invested, isShared, leftEur, onPlatforms, payoutBreakdown, payoutSplit, sharesOf, waitingShared } from './money';
import type { Deal, Expense, Payout, Platform, SharePeriod } from './types';

const V = 'id-vlad', M = 'id-max', B = 'id-bogdan';
const p1: SharePeriod = { id: 'p1', starts_on: '2026-01-01', parts: { [V]: 50, [M]: 25, [B]: 25 } };
const p2: SharePeriod = { id: 'p2', starts_on: '2026-12-10', parts: { [V]: 40, [M]: 30, [B]: 30 } };

let n = 0;
const deal = (date: string, qty: number, amt: number, status: Deal['status'] = 'done', platform: Platform = 'g2g'): Deal => ({
  id: 'd' + n++, bot_id: 'pvp', occurred_at: `${date}T10:00:00Z`, gold_qty: qty, amount_eur: amt,
  status, source: 'manual', platform, created_by: V,
});
/** Other spending someone paid from their own pocket: it waits until Vlad picks it in a payout. */
/** `payout_id`, when given, is the payout that returned all of it. */
const exp = (date: string, amt: number, paid_by = M, payout_id: string | null = null): Expense => ({
  id: 'x' + n++, date, amount_eur: amt, kind: 'other', note: '', paid_by, payout_id: null,
  returns: payout_id ? [{ payout_id, amount_eur: amt }] : [], created_by: M,
});
/** A subscription: a shared cost, counted in everyone's share at once. */
const sub = (date: string, amt: number, paid_by = M, payout_id: string | null = null): Expense => ({ ...exp(date, amt, paid_by), kind: 'sub', payout_id });
const payout = (date: string, amt: number, platform: Platform = 'g2g'): Payout => ({ id: 'po' + n++, date, amount_eur: amt, note: '', platform, created_by: V });

test('currentPeriod is the latest period that has started', () => {
  expect(currentPeriod([p1, p2], '2026-12-09').id).toBe('p1');
  expect(currentPeriod([p2, p1], '2026-12-10').id).toBe('p2');
});

test('the balance is completed deals minus payouts', () => {
  const deals = [deal('2026-12-12', 0, 400), deal('2026-12-13', 0, 99, 'in_progress')];
  expect(onPlatforms(deals, [payout('2026-12-17', 300)])).toEqual({ income: 400, paidOut: 300, balance: 100, by: { g2g: 100, eldorado: 0 } });
});

test('each platform has its own balance, a payout touches only the one it is from, and they add up to the total', () => {
  const deals = [deal('2026-12-12', 0, 400), deal('2026-12-13', 0, 100.1, 'done', 'eldorado'), deal('2026-12-14', 0, 99, 'in_progress', 'eldorado')];
  const r = onPlatforms(deals, [payout('2026-12-17', 30.05, 'eldorado')]);
  expect(r).toEqual({ income: 500.1, paidOut: 30.05, balance: 470.05, by: { g2g: 400, eldorado: 70.05 } });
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

test("a partner's share of a deal goes by the shares in force on the deal's Kyiv day", () => {
  // 22:30 UTC on 9 December is already the 10th in Kyiv, when the new shares start.
  const late = { ...deal('2026-12-09', 100, 200), occurred_at: '2026-12-09T22:30:00Z' };
  expect([V, M, B].map((id) => dealShare(deal('2026-12-09', 100, 200), [p1, p2], id))).toEqual([100, 50, 50]);
  expect([V, M, B].map((id) => dealShare(late, [p1, p2], id))).toEqual([80, 60, 60]);
  expect(dealShare(late, [], M)).toBe(0);
  expect(dealShare(late, [p1], 'someone else')).toBe(0);
});

test('two returned expenses of one partner come back as one sum', () => {
  expect(payoutSplit(100, [exp('2026-12-12', 20), exp('2026-12-13', 5)], p1).back).toEqual({ [M]: 25 });
});

test("after that payout the spec example shows 50/25/25 and Bogdan's +10", () => {
  const { balance } = onPlatforms([deal('2026-12-12', 0, 400)], [payout('2026-12-17', 300)]);
  expect(sharesOf(balance, p1)).toEqual({ [V]: 50, [M]: 25, [B]: 25 });
  expect(invested([exp('2026-12-12', 20, M, 'po1'), exp('2026-12-14', 10, B)])).toEqual({ [B]: 10 });
});

test('subscriptions and services are shared costs; Other and the old G2G payout fee are not', () => {
  expect(['sub', 'services', 'other', 'fee'].map((k) => isShared(k as Expense['kind']))).toEqual([true, true, false, false]);
});

test("a subscription waiting comes off everyone's share at once and goes to whoever paid; Other stays invested", () => {
  const xs = [sub('2026-12-12', 6), exp('2026-12-14', 10, B)];
  expect(balanceShares(100, xs, p1)).toEqual({ [V]: 47, [M]: 29.5, [B]: 23.5 });
  expect(invested(xs)).toEqual({ [B]: 10 });
});

test('with less on G2G than the subscriptions waiting, a share can be below zero', () => {
  expect(balanceShares(0, [sub('2026-12-12', 6)], p1)).toEqual({ [V]: -3, [M]: 4.5, [B]: -1.5 });
});

test('a returned subscription no longer changes the shares or what is invested', () => {
  const xs = [sub('2026-12-12', 6, M, 'po1')];
  expect(balanceShares(100, xs, p1)).toEqual({ [V]: 50, [M]: 25, [B]: 25 });
  expect(invested(xs)).toEqual({});
});

test('a payout returns the subscriptions and services waiting up to its date, oldest first', () => {
  const late = sub('2099-01-01', 3), first = sub('2026-12-12', 6), done = sub('2026-12-01', 4, M, 'po1'), svc = { ...sub('2026-12-10', 2), kind: 'services' as const };
  expect(waitingShared([late, first, done, exp('2026-12-11', 10), svc], '2026-12-17')).toEqual([svc, first]);
  expect(waitingShared([first], '2026-12-11')).toEqual([]);
});

test('a payout gives a returned subscription back to whoever paid', () => {
  expect(payoutSplit(100, [sub('2026-12-12', 6, M, 'po1')], p1)).toEqual({ back: { [M]: 6 }, rest: 94, parts: { [V]: 47, [M]: 23.5, [B]: 23.5 } });
});

test('what is left of an Other expense is its amount less what payouts returned of it', () => {
  const pc: Expense = { ...exp('2026-12-10', 1000, V), returns: [{ payout_id: 'po1', amount_eur: 200 }] };
  expect(leftEur(pc)).toBe(800);
  expect(leftEur(pc, 'po1')).toBe(1000);
  expect(invested([pc])).toEqual({ [V]: 800 });
});

test('a payout that returns part of an Other expense splits only that part', () => {
  const pc: Expense = { ...exp('2026-12-10', 1000, V), note: 'Computer', returns: [{ payout_id: 'po1', amount_eur: 200 }] };
  const r = payoutBreakdown({ id: 'po1', date: '2026-12-17', amount_eur: 300, note: '', platform: 'g2g', created_by: V }, [pc], [p1]);
  expect(r).toMatchObject({ back: { [V]: 200 }, parts: { [V]: 50, [M]: 25, [B]: 25 } });
  expect(r.total).toEqual({ [V]: 250, [M]: 25, [B]: 25 });
  expect(r.returned.map((x) => x.amount_eur)).toEqual([200]);
});

test('shares are rounded to cents and add up to the amount exactly', () => {
  expect(sharesOf(280.1, p1)).toEqual({ [V]: 140.05, [M]: 70.03, [B]: 70.02 });
  expect(sharesOf(100.4, p1)).toEqual({ [V]: 50.2, [M]: 25.1, [B]: 25.1 });
});

test('a payout breaks down into what each partner gets: no withdrawal fee comes off', () => {
  const p: Payout = { id: 'po9', date: '2026-12-17', amount_eur: 300, note: '', platform: 'g2g', created_by: V };
  const r = payoutBreakdown(p, [exp('2026-12-12', 20, M, 'po9'), exp('2026-12-13', 10, B)], [p1]);
  expect(r).toMatchObject({ back: { [M]: 20 }, parts: { [V]: 140, [M]: 70, [B]: 70 } });
  expect(r).not.toHaveProperty('fee');
  expect(r.total).toEqual({ [V]: 140, [M]: 90, [B]: 70 });
  expect(r.returned.map((x) => x.amount_eur)).toEqual([20]);
  expect(r.cuts.map((c) => c.by)).toEqual([{ [V]: 10, [M]: 5, [B]: 5 }]);
  expect(r.start).toEqual({ [V]: 150, [M]: 75, [B]: 75 });
});

/** A small fixed-seed generator, so these checks are the same on every run. */
const seeded = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

test('splitting any amount by any shares adds up to the cent, and each part is within a cent of its exact share', () => {
  const r = seeded(7);
  for (let i = 0; i < 20000; i++) {
    const cents = Math.floor(r() * 5_000_000) - 1_000_000; // also negative balances
    const a = Math.floor(r() * 10001), b = Math.floor(r() * (10001 - a)); // hundredths of a percent
    const period: SharePeriod = { id: 'p', starts_on: '2026-01-01', parts: { [V]: a / 100, [M]: b / 100, [B]: (10000 - a - b) / 100 } };
    const parts = sharesOf(cents / 100, period);
    const sum = Object.values(parts).reduce((s, x) => s + Math.round(x * 100), 0);
    expect(sum).toBe(cents);
    for (const [id, pct] of Object.entries(period.parts)) expect(Math.abs(parts[id] * 100 - (cents * pct) / 100)).toBeLessThan(1 + 1e-6);
  }
});

test('a payout always adds up: investments returned + every share = the amount withdrawn', () => {
  const r = seeded(11);
  for (let i = 0; i < 5000; i++) {
    const amountC = 1000 + Math.floor(r() * 2_000_000);
    const backC = Math.floor(r() * (amountC / 4));
    const p: Payout = { id: 'po', date: '2026-12-17', amount_eur: amountC / 100, note: '', platform: 'g2g', created_by: V };
    const r2 = payoutBreakdown(p, [exp('2026-12-01', backC / 100, M, 'po')], [p1]);
    const cents = (o: Record<string, number>) => Object.values(o).reduce((s, x) => s + Math.round(x * 100), 0);
    expect(cents(r2.total)).toBe(amountC);
    expect(cents(r2.cuts[0].by)).toBe(backC);
    expect(cents(r2.start)).toBe(amountC);
    for (const id of Object.keys(r2.parts)) expect(Math.round(r2.start[id] * 100) - Math.round(r2.cuts[0].by[id] * 100)).toBe(Math.round(r2.parts[id] * 100));
  }
});
