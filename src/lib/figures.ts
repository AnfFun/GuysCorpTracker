import type { AllData } from '../data/api';
import { kyivDateOf } from './dates';
import { balanceShares, currentPeriod, dealShare, doneDeals, onPlatforms, sumEur, toCents } from './money';
import { inRange, type Range } from './period';
import type { Deal, Expense, SharePeriod } from './types';

/** What a partner can count on of the money on the platforms now. Subscriptions and services waiting already count;
 *  below zero (less on the platforms than they add up to) shows as 0. */
export const myShareNow = (data: AllData, meId: string | undefined, today: string): number => {
  if (!meId) return 0;
  const { balance } = onPlatforms(data.deals, data.payouts);
  return Math.max(0, balanceShares(balance, data.expenses, currentPeriod(data.periods, today))[meId] ?? 0);
};

export interface DealTotals {
  count: number;
  gold: number;
  amount: number;
  /** The part of the partner looking. */
  mine: number;
  /** Euros for a gram, over the deals that say how much gold they were for; null without any. */
  perGram: number | null;
}

export const dealTotals = (deals: Deal[], periods: SharePeriod[], meId: string | undefined): DealTotals => {
  const withGold = deals.filter((d) => d.gold_qty > 0);
  const gold = withGold.reduce((s, d) => s + d.gold_qty, 0);
  return {
    count: deals.length,
    gold,
    amount: sumEur(deals, (d) => d.amount_eur),
    mine: sumEur(deals, (d) => dealShare(d, periods, meId)),
    perGram: gold > 0 ? sumEur(withGold, (d) => d.amount_eur) / gold : null,
  };
};

/** What came in from finished deals in a period, and what was paid out in it. */
export const moneyIn = (data: AllData, r: Range): { income: number; paidOut: number } => ({
  income: sumEur(doneDeals(data.deals).filter((d) => inRange(kyivDateOf(d.occurred_at), r)), (d) => d.amount_eur),
  paidOut: sumEur(data.payouts.filter((p) => inRange(p.date, r)), (p) => p.amount_eur),
});

export const expenseTotal = (expenses: Expense[]): number => sumEur(expenses, (x) => x.amount_eur);

export interface PeriodSummary {
  income: number;
  expenses: number;
  paidOut: number;
  deals: number;
  gold: number;
}

/** What a period came to: finished deals, everything spent, everything paid out. */
export const periodSummary = (data: AllData, r: Range): PeriodSummary => {
  const deals = doneDeals(data.deals).filter((d) => inRange(kyivDateOf(d.occurred_at), r)), t = dealTotals(deals, data.periods, undefined);
  return { ...moneyIn(data, r), expenses: expenseTotal(data.expenses.filter((x) => inRange(x.date, r))), deals: t.count, gold: t.gold };
};

/** One summary less another: money in whole cents, so nothing is lost to floating point. */
export const less = (a: PeriodSummary, b: PeriodSummary): PeriodSummary => {
  const eur = (x: number, y: number) => (toCents(x) - toCents(y)) / 100;
  return { income: eur(a.income, b.income), expenses: eur(a.expenses, b.expenses), paidOut: eur(a.paidOut, b.paidOut), deals: a.deals - b.deals, gold: Number((a.gold - b.gold).toFixed(4)) };
};
