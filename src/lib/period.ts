import { addDays, kyivDateOf } from './dates';
import { dmy } from './format';
import { doneDeals, earn } from './money';
import type { Deal, FarmEntry, Payout } from './types';

/** A period to look at. Dates are Kyiv calendar days (YYYY-MM-DD); a month is YYYY-MM. */
export type Period =
  | { kind: 'all' }
  | { kind: 'this-month' }
  | { kind: 'last-month' }
  | { kind: 'last-7' }
  | { kind: 'month'; month: string }
  | { kind: 'range'; from: string; to: string };

/** Inclusive first and last day; null means open on that side. */
export interface Range {
  from: string | null;
  to: string | null;
}

const lastDay = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};
const monthBefore = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const whole = (month: string): Range => ({ from: `${month}-01`, to: lastDay(month) });

export const periodRange = (p: Period, today: string): Range => {
  switch (p.kind) {
    case 'all': return { from: null, to: null };
    case 'this-month': return whole(today.slice(0, 7));
    case 'last-month': return whole(monthBefore(today.slice(0, 7)));
    case 'last-7': return { from: addDays(today, -6), to: today };
    case 'month': return whole(p.month);
    case 'range': return { from: p.from || null, to: p.to || null };
  }
};

export const inRange = (date: string, r: Range): boolean => (r.from == null || date >= r.from) && (r.to == null || date <= r.to);

export const monthLabel = (month: string): string => dmy(`${month}-01`).slice(2);

export const periodLabel = (p: Period): string => {
  switch (p.kind) {
    case 'all': return 'All time';
    case 'this-month': return 'This month';
    case 'last-month': return 'Last month';
    case 'last-7': return 'Last 7 days';
    case 'month': return monthLabel(p.month);
    case 'range': return `${p.from ? dmy(p.from) : '…'} – ${p.to ? dmy(p.to) : '…'}`;
  }
};

export interface DealMonth {
  month: string;
  deals: number;
  gold: number;
  earned: number;
  perGold: number;
  paidOut: number;
}

/** Completed deals and payouts summed per Kyiv month, newest first. */
export const dealsByMonth = (deals: Deal[], payouts: Payout[]): DealMonth[] => {
  const rows = new Map<string, DealMonth>();
  const row = (month: string) => rows.get(month) ?? rows.set(month, { month, deals: 0, gold: 0, earned: 0, perGold: 0, paidOut: 0 }).get(month)!;
  for (const d of doneDeals(deals)) {
    const r = row(kyivDateOf(d.occurred_at).slice(0, 7));
    r.deals += 1;
    r.gold += d.gold_qty;
    r.earned += d.amount_eur;
  }
  for (const p of payouts) row(p.date.slice(0, 7)).paidOut += p.amount_eur;
  return [...rows.values()]
    .map((r) => ({ ...r, earned: Math.round(r.earned * 100) / 100, perGold: r.gold ? r.earned / r.gold : 0 }))
    .sort((a, b) => b.month.localeCompare(a.month));
};

export interface FarmMonth {
  month: string;
  gold: number;
  hours: number;
  gph: number;
}

/** Farmed gold and hours summed per month, newest first. */
export const farmByMonth = (entries: FarmEntry[]): FarmMonth[] => {
  const rows = new Map<string, FarmMonth>();
  for (const e of entries) {
    const month = e.date.slice(0, 7);
    const r = rows.get(month) ?? rows.set(month, { month, gold: 0, hours: 0, gph: 0 }).get(month)!;
    r.gold += earn(e);
    r.hours += e.hours || 0;
  }
  return [...rows.values()].map((r) => ({ ...r, gph: r.hours ? r.gold / r.hours : 0 })).sort((a, b) => b.month.localeCompare(a.month));
};

/** Completed deals in a period: euros earned, gold sold, how many, and the price per 1g. */
export const dealStats = (deals: Deal[], r: Range) => {
  const rows = doneDeals(deals).filter((d) => inRange(kyivDateOf(d.occurred_at), r));
  const earned = Math.round(rows.reduce((s, d) => s + d.amount_eur, 0) * 100) / 100;
  const gold = rows.reduce((s, d) => s + d.gold_qty, 0);
  return { earned, gold, deals: rows.length, perGold: gold ? earned / gold : 0 };
};

/** Farm entries in a period: gold, hours, gold per hour, and gold and hours per bot. */
export const farmStats = (entries: FarmEntry[], r: Range) => {
  const bots: Record<string, { gold: number; hours: number }> = {};
  let gold = 0, hours = 0;
  for (const e of entries) {
    if (!inRange(e.date, r)) continue;
    const g = earn(e), h = e.hours || 0;
    gold += g;
    hours += h;
    const b = (bots[e.bot_id] ??= { gold: 0, hours: 0 });
    b.gold += g;
    b.hours += h;
  }
  return { gold, hours, gph: hours ? gold / hours : 0, bots };
};
