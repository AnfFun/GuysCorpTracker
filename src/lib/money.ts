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

/** An amount split by a share period's percentages, in whole cents that add up to the amount exactly.
 *  Leftover cents go to the largest remainders (ties: in the period's order). */
export const sharesOf = (amount: number, period: SharePeriod | undefined): Record<string, number> => {
  if (!period) return {};
  const total = Math.round(amount * 100);
  const parts = Object.entries(period.parts).map(([id, pct], i) => {
    const raw = (total * pct) / 100;
    const cents = Math.floor(raw + 1e-9);
    return { id, i, cents, rem: raw - cents };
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
  const rest = amount - sum(returned, (x) => x.amount_eur);
  return { back, rest, parts: sharesOf(rest, period) };
};

/** G2G's withdrawal fee in euros, to the cent: a percentage of the amount plus a fixed amount; an empty part counts as 0. */
export const withdrawalFee = (amount: number, pct: number | null, fixed: number | null): number =>
  Math.round(amount * (pct ?? 0) + (fixed ?? 0) * 100) / 100;

/** A payout after G2G's withdrawal fee: the fee, what was received, and the fee spelled out ("2.99% + €2.99"). */
export const afterFee = (p: Pick<Payout, 'amount_eur' | 'fee_pct' | 'fee_fixed_eur'>) => {
  const fee = withdrawalFee(p.amount_eur, p.fee_pct, p.fee_fixed_eur);
  const parts = [p.fee_pct ? `${p.fee_pct}%` : '', p.fee_fixed_eur ? `€${p.fee_fixed_eur.toFixed(2)}` : ''].filter(Boolean);
  return { fee, received: Math.round((p.amount_eur - fee) * 100) / 100, rule: parts.join(' + ') };
};

/** Everything about one payout: the G2G fee, what was received, the investments it returned, and per partner
 *  the share of profit (parts), the investments back (back) and what to send in total. */
export const payoutBreakdown = (p: Payout, expenses: Expense[], periods: SharePeriod[]) => {
  const returned = expenses.filter((x) => x.payout_id === p.id).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const period = periods.length ? periodAt(periods, p.date) : undefined;
  const net = afterFee(p);
  const split = payoutSplit(net.received, returned, period);
  const ids = new Set([...Object.keys(split.parts), ...Object.keys(split.back)]);
  const total = Object.fromEntries([...ids].map((id) => [id, Math.round(((split.parts[id] ?? 0) + (split.back[id] ?? 0)) * 100) / 100]));
  return { ...net, ...split, returned, period, total };
};
