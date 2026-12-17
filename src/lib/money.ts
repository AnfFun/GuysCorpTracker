import type { Deal, Expense, FarmEntry, Payout, SharePeriod } from './types';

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

export const earn = (e: Pick<FarmEntry, 'gold_per_hour' | 'hours'>): number => (e.gold_per_hour || 0) * (e.hours || 0);

/** Gold and hours of entries dated on or after `since`, for one bot or all. */
export const farmTotals = (entries: FarmEntry[], since: string, botId?: string): { gold: number; hours: number } => {
  const rows = entries.filter((e) => e.date >= since && (botId == null || e.bot_id === botId));
  return { gold: sum(rows, earn), hours: sum(rows, (e) => e.hours || 0) };
};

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

/** Money on G2G now: completed deals minus everything Vlad has paid out. */
export const g2g = (deals: Deal[], payouts: Payout[]): { income: number; paidOut: number; balance: number } => {
  const income = sumEur(doneDeals(deals), (d) => d.amount_eur);
  const paidOut = sumEur(payouts, (p) => p.amount_eur);
  return { income, paidOut, balance: (toCents(income) - toCents(paidOut)) / 100 };
};

/** What each partner paid from his own pocket and has not had back yet. */
export const invested = (expenses: Expense[]): Record<string, number> => {
  const cents: Record<string, number> = {};
  for (const x of expenses) if (x.payout_id == null && x.paid_by) cents[x.paid_by] = (cents[x.paid_by] || 0) + toCents(x.amount_eur);
  return Object.fromEntries(Object.entries(cents).map(([id, c]) => [id, c / 100]));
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

/** A payout: the picked expenses go back to whoever paid them, the rest is split by shares. */
export const payoutSplit = (amount: number, returned: Expense[], period: SharePeriod | undefined) => {
  const back = invested(returned.map((x) => ({ ...x, payout_id: null })));
  const rest = (toCents(amount) - sum(returned, (x) => toCents(x.amount_eur))) / 100;
  return { back, rest, parts: sharesOf(rest, period) };
};

/** G2G's withdrawal fee in euros, to the cent: a percentage of the amount plus a fixed amount; an empty part counts as 0. */
export const withdrawalFee = (amount: number, pct: number | null, fixed: number | null): number => {
  // Whole cents × hundredths of a percent, rounded half up as Postgres does: 6.25 at 2.32% is 0.145 → 0.15.
  const num = toCents(amount) * Math.round((pct ?? 0) * 100) + toCents(fixed ?? 0) * 10000;
  return Math.floor((num + 5000) / 10000) / 100;
};

/** A payout after G2G's withdrawal fee: the fee, what was received, and the fee spelled out ("2.99% + €2.99"). */
export const afterFee = (p: Pick<Payout, 'amount_eur' | 'fee_pct' | 'fee_fixed_eur'>) => {
  const fee = withdrawalFee(p.amount_eur, p.fee_pct, p.fee_fixed_eur);
  const parts = [p.fee_pct ? `${p.fee_pct}%` : '', p.fee_fixed_eur ? `€${p.fee_fixed_eur.toFixed(2)}` : ''].filter(Boolean);
  return { fee, received: (toCents(p.amount_eur) - toCents(fee)) / 100, rule: parts.join(' + ') };
};

/** Everything about one payout: the G2G fee, what was received, the investments it returned, and per partner
 *  the share of profit (parts), the investments back (back) and what to send in total.
 *  Spelled out per partner: the share before investments (start), less what each returned investment took
 *  from it (cuts: each one split by the period's percentages), is the share of profit, to the cent. */
export const payoutBreakdown = (p: Payout, expenses: Expense[], periods: SharePeriod[]) => {
  const returned = expenses.filter((x) => x.payout_id === p.id).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const period = periods.length ? periodAt(periods, p.date) : undefined;
  const net = afterFee(p);
  const split = payoutSplit(net.received, returned, period);
  const ids = new Set([...Object.keys(split.parts), ...Object.keys(split.back)]);
  const total = Object.fromEntries([...ids].map((id) => [id, (toCents(split.parts[id] ?? 0) + toCents(split.back[id] ?? 0)) / 100]));
  const cuts = returned.map((x) => ({ x, by: sharesOf(x.amount_eur, period) }));
  const start = Object.fromEntries(Object.entries(split.parts).map(([id, v]) => [id, (toCents(v) + sum(cuts, (c) => toCents(c.by[id] ?? 0))) / 100]));
  return { ...net, ...split, returned, period, total, cuts, start };
};
