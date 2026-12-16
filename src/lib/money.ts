import { addDays, kyivDateOf } from './dates';
import type { Deal, Expense, FarmEntry, Payout, SharePeriod } from './types';

const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);

export const earn = (e: Pick<FarmEntry, 'gold_per_hour' | 'hours'>): number => (e.gold_per_hour || 0) * (e.hours || 0);

/** Gold and hours of entries dated on or after `since`, for one bot or all. */
export const farmTotals = (entries: FarmEntry[], since: string, botId?: string): { gold: number; hours: number } => {
  const rows = entries.filter((e) => e.date >= since && (botId == null || e.bot_id === botId));
  return { gold: sum(rows, earn), hours: sum(rows, (e) => e.hours || 0) };
};

/** Euros per 1g over the last 30 days, from deals that name a gold amount. */
export const avgPricePerGold = (deals: Deal[], today: string): number => {
  const from = addDays(today, -30);
  const rows = deals.filter((d) => d.gold_qty > 0 && kyivDateOf(d.occurred_at) >= from);
  const qty = sum(rows, (d) => d.gold_qty);
  return qty ? sum(rows, (d) => d.amount_eur) / qty : 0;
};

export const doneDeals = (deals: Deal[]) => deals.filter((d) => d.status === 'done');

export const totals = (deals: Deal[], expenses: Expense[]) => {
  const income = sum(doneDeals(deals), (d) => d.amount_eur);
  const ex = sum(expenses, (x) => x.amount_eur);
  return { income, expenses: ex, profit: income - ex };
};

const byStart = (periods: SharePeriod[]) => [...periods].sort((a, b) => a.starts_on.localeCompare(b.starts_on));

/** The period in force on `date`: the latest one that started on or before it (or the earliest one). */
export const periodAt = (periods: SharePeriod[], date: string): SharePeriod => {
  const sorted = byStart(periods);
  let p = sorted[0];
  for (const x of sorted) if (x.starts_on <= date) p = x;
  return p;
};

export const currentPeriod = (periods: SharePeriod[], today: string): SharePeriod => periodAt(periods, today);

/** Each partner's part of the profit: every deal and expense is split by the shares in force on its Kyiv date. */
export const partnerProfit = (deals: Deal[], expenses: Expense[], periods: SharePeriod[]): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!periods.length) return out;
  for (const p of periods) for (const id of Object.keys(p.parts)) out[id] = 0;
  const add = (date: string, amount: number) => {
    const p = periodAt(periods, date);
    for (const [id, pct] of Object.entries(p.parts)) out[id] = (out[id] || 0) + (amount * pct) / 100;
  };
  for (const d of doneDeals(deals)) add(kyivDateOf(d.occurred_at), d.amount_eur);
  for (const x of expenses) add(x.date, -x.amount_eur);
  return out;
};

/** Money on G2G now: completed deals minus everything Vlad has paid out. */
export const g2g = (deals: Deal[], payouts: Payout[]): { income: number; paidOut: number; balance: number } => {
  const income = sum(doneDeals(deals), (d) => d.amount_eur);
  const paidOut = sum(payouts, (p) => p.amount_eur);
  return { income, paidOut, balance: income - paidOut };
};

/** What each partner paid from his own pocket and has not had back yet. */
export const invested = (expenses: Expense[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const x of expenses) if (x.payout_id == null && x.paid_by) out[x.paid_by] = (out[x.paid_by] || 0) + x.amount_eur;
  return out;
};

/** An amount split by a share period's percentages. */
export const sharesOf = (amount: number, period: SharePeriod | undefined): Record<string, number> =>
  period ? Object.fromEntries(Object.entries(period.parts).map(([id, pct]) => [id, (amount * pct) / 100])) : {};

/** A payout: the picked expenses go back to whoever paid them, the rest is split by shares. */
export const payoutSplit = (amount: number, returned: Expense[], period: SharePeriod | undefined) => {
  const back = invested(returned.map((x) => ({ ...x, payout_id: null })));
  const rest = amount - sum(returned, (x) => x.amount_eur);
  return { back, rest, parts: sharesOf(rest, period) };
};
