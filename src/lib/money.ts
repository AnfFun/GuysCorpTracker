import { kyivDateOf } from './dates';
import { PLATFORMS } from './platforms';
import type { Deal, Expense, ExpenseKind, Payout, Platform, SharePeriod } from './types';

const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);

/**
 * Money is added and split in whole cents (and percentages in hundredths), so no cent is lost to floating point.
 * A half cent rounds away from zero, as Postgres numeric does: 1.005 → 101 cents, although 1.005 × 100 is 100.4999… in floating point.
 */
export const toCents = (x: number): number => {
  const v = Number((x * 100).toPrecision(15));
  return Math.sign(v) * Math.round(Math.abs(v));
};
/** An amount rounded to whole cents. */
export const roundEur = (x: number): number => toCents(x) / 100;
/** Adds money in whole cents. */
export const sumEur = <T>(a: T[], f: (x: T) => number): number => sum(a, (x) => toCents(f(x))) / 100;

export const doneDeals = (deals: Deal[]) => deals.filter((d) => d.status === 'done');

const byStart = (periods: SharePeriod[]) => [...periods].sort((a, b) => a.starts_on.localeCompare(b.starts_on));

/** The period in force on `date`: the latest one that started on or before it (or the earliest one). */
export const periodAt = (periods: SharePeriod[], date: string): SharePeriod => {
  const sorted = byStart(periods);
  let p = sorted[0];
  for (const x of sorted) if (x.starts_on <= date) p = x;
  return p;
};

export const currentPeriod = (periods: SharePeriod[], today: string): SharePeriod => periodAt(periods, today);

/** Completed deals minus everything Vlad has paid out. */
const held = (deals: Deal[], payouts: Payout[]) => {
  const income = sumEur(doneDeals(deals), (d) => d.amount_eur);
  const paidOut = sumEur(payouts, (p) => p.amount_eur);
  return { income, paidOut, balance: (toCents(income) - toCents(paidOut)) / 100 };
};

/** Money on the platforms now: all of it together, and by platform what each one holds. */
export const onPlatforms = (deals: Deal[], payouts: Payout[]): { income: number; paidOut: number; balance: number; by: Record<Platform, number> } => ({
  ...held(deals, payouts),
  by: Object.fromEntries(PLATFORMS.map(({ id }) => [id, held(deals.filter((d) => d.platform === id), payouts.filter((p) => p.platform === id)).balance])) as Record<Platform, number>,
});

/** Subscriptions and services are shared costs: they count in everyone's share at once, and the next payout returns
 *  them to whoever paid by itself. Other spending (and the old G2G payout fee) waits until Vlad picks it. */
export const isShared = (kind: ExpenseKind): boolean => kind === 'sub' || kind === 'services';

/** What each partner paid for these expenses, in all. */
export const paidBy = (expenses: Expense[]): Record<string, number> => {
  const cents: Record<string, number> = {};
  for (const x of expenses) if (x.paid_by) cents[x.paid_by] = (cents[x.paid_by] || 0) + toCents(x.amount_eur);
  return Object.fromEntries(Object.entries(cents).map(([id, c]) => [id, c / 100]));
};

/** What is left to return of an Other expense: its amount less what payouts returned of it, leaving out the part
 *  `exceptPayoutId` returns (so a payout being edited can return its own part again). */
export const leftEur = (x: Expense, exceptPayoutId?: string): number =>
  (toCents(x.amount_eur) - sum((x.returns ?? []).filter((r) => r.payout_id !== exceptPayoutId), (r) => toCents(r.amount_eur))) / 100;

/** Other spending each partner paid from their own pocket and has not had back yet: what is left of it. */
export const invested = (expenses: Expense[]): Record<string, number> =>
  paidBy(expenses.filter((x) => !isShared(x.kind)).map((x) => ({ ...x, amount_eur: leftEur(x) })).filter((x) => x.amount_eur > 0));

const byDate = (a: Expense, b: Expense) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

/** The subscriptions and services a payout on `date` returns by itself: those waiting, dated on or before it, oldest first. */
export const waitingShared = (expenses: Expense[], date: string): Expense[] =>
  expenses.filter((x) => isShared(x.kind) && x.payout_id == null && x.date <= date).sort(byDate);

/** The money on the platforms now, step by step: the subscriptions and services waiting go back to whoever paid them (back),
 *  what is left (rest, below zero when they hold less than what is waiting) is split by the period (parts). */
export const balanceSplit = (balance: number, expenses: Expense[], period: SharePeriod | undefined) =>
  payoutSplit(balance, expenses.filter((x) => x.payout_id == null && isShared(x.kind)), period);

/** Each partner's part of the money on the platforms now: their percentage of what is left, plus the subscriptions and services
 *  they paid themselves (see balanceSplit). Can be below zero. */
export const balanceShares = (balance: number, expenses: Expense[], period: SharePeriod | undefined): Record<string, number> => {
  const { parts, back } = balanceSplit(balance, expenses, period);
  const ids = new Set([...Object.keys(parts), ...Object.keys(back)]);
  return Object.fromEntries([...ids].map((id) => [id, (toCents(parts[id] ?? 0) + toCents(back[id] ?? 0)) / 100]));
};

/** An amount split by a share period's percentages, in whole cents that add up to the amount exactly.
 *  Leftover cents go to the largest remainders (ties: in the period's order). */
export const sharesOf = (amount: number, period: SharePeriod | undefined): Record<string, number> => {
  if (!period) return {};
  const total = toCents(amount);
  const parts = Object.entries(period.parts).map(([id, pct], i) => {
    const num = total * Math.round(pct * 100); // cents × hundredths of a percent: an exact integer
    const cents = Math.floor(num / 10000);
    return { id, i, cents, rem: num - cents * 10000 };
  });
  let left = total - parts.reduce((s, p) => s + p.cents, 0);
  for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left <= 0) break;
    p.cents += 1;
    left -= 1;
  }
  return Object.fromEntries(parts.map((p) => [p.id, p.cents / 100]));
};

/** One partner's share of a deal: its amount split by the shares in force on the deal's Kyiv day, with the same exact
 *  split as everything else, so the partners' shares add up to the deal to the cent. */
export const dealShare = (d: Deal, periods: SharePeriod[], id: string | undefined): number =>
  (id && periods.length ? sharesOf(d.amount_eur, periodAt(periods, kyivDateOf(d.occurred_at)))[id] ?? 0 : 0);

/** A payout: the picked expenses go back to whoever paid them, the rest is split by shares. */
export const payoutSplit = (amount: number, returned: Expense[], period: SharePeriod | undefined) => {
  const back = paidBy(returned);
  const rest = (toCents(amount) - sum(returned, (x) => toCents(x.amount_eur))) / 100;
  return { back, rest, parts: sharesOf(rest, period) };
};

/** Who gets what from a payout of `amount` that returns these expenses: per partner the share of profit (parts),
 *  the investments back (back) and what to send in total. No withdrawal fee is counted.
 *  Spelled out per partner: the share before investments (start), less what each returned investment took
 *  from it (cuts: each one split by the period's percentages), is the share of profit, to the cent. */
export const splitOf = (amount: number, returnedExpenses: Expense[], period: SharePeriod | undefined) => {
  const returned = [...returnedExpenses].sort(byDate);
  const split = payoutSplit(amount, returned, period);
  const ids = new Set([...Object.keys(split.parts), ...Object.keys(split.back)]);
  const total = Object.fromEntries([...ids].map((id) => [id, (toCents(split.parts[id] ?? 0) + toCents(split.back[id] ?? 0)) / 100]));
  const cuts = returned.map((x) => ({ x, by: sharesOf(x.amount_eur, period) }));
  const start = Object.fromEntries(Object.entries(split.parts).map(([id, v]) => [id, (toCents(v) + sum(cuts, (c) => toCents(c.by[id] ?? 0))) / 100]));
  return { ...split, returned, period, total, cuts, start };
};
export type Split = ReturnType<typeof splitOf>;

/** Everything about one saved payout (see splitOf): what it returned, and who gets what. */
export const payoutBreakdown = (p: Payout, expenses: Expense[], periods: SharePeriod[]): Split => {
  // The subscriptions and services it returned, whole, and of each Other expense the part it returned.
  const returned = [
    ...expenses.filter((x) => isShared(x.kind) && x.payout_id === p.id),
    ...expenses.flatMap((x) => (isShared(x.kind) ? [] : (x.returns ?? []).filter((r) => r.payout_id === p.id).map((r) => ({ ...x, amount_eur: r.amount_eur })))),
  ];
  return splitOf(p.amount_eur, returned, periods.length ? periodAt(periods, p.date) : undefined);
};
