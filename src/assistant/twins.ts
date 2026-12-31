import type { AllData } from '../data/api';
import type { DealDraft } from '../deals/dealActions';
import type { ExpenseDraft } from '../deals/expenseActions';
import { draftOfPayout, type PayoutDraft } from '../deals/payoutActions';
import { addDays, kyivDateOf } from '../lib/dates';
import { dm, eur } from '../lib/format';
import { toCents } from '../lib/money';
import { platformName } from '../lib/platforms';
import type { Deal, Expense } from '../lib/types';
import { gram } from './gram';
import type { Action, Card } from './types';

const WEEK = 7;

export const draftOf = (d: Deal): DealDraft => ({ bot_id: d.bot_id, platform: d.platform, date: kyivDateOf(d.occurred_at), gold: d.gold_qty, amount: d.amount_eur });
export const draftOfExpense = (x: Expense): ExpenseDraft => ({ note: x.note, amount: x.amount_eur, date: x.date, kind: x.kind, paid_by: x.paid_by });
const cents = (a: { amount: number }, b: { amount: number }) => toCents(a.amount) === toCents(b.amount);
const word = (s: string) => s.trim().toLowerCase();
export const alike = (a: DealDraft, b: DealDraft): boolean => a.bot_id === b.bot_id && a.platform === b.platform && a.gold === b.gold && cents(a, b);
const alikeExpense = (a: ExpenseDraft, b: ExpenseDraft) => word(a.note) === word(b.note) && a.kind === b.kind && a.paid_by === b.paid_by && cents(a, b);
const alikePayout = (a: PayoutDraft, b: PayoutDraft) => a.platform === b.platform && cents(a, b);

/** The new record of a card, and those like it: entered ones, and one waiting on another card. */
const kin = (a: Action, data: AllData): { date: string; entered: { date: string; text: string }[]; like: (other: Action) => boolean } | null => {
  if (a.op !== 'add') return null;
  if (a.type === 'deal') return {
    date: a.draft.date, like: (b) => b.type === 'deal' && b.op === 'add' && alike(b.draft, a.draft),
    entered: data.deals.map(draftOf).filter((x) => alike(x, a.draft)).map((x) => ({ date: x.date, text: `${gram(x.gold)}, ${eur(x.amount)}` })),
  };
  if (a.type === 'expense') return {
    date: a.draft.date, like: (b) => b.type === 'expense' && b.op === 'add' && alikeExpense(b.draft, a.draft),
    entered: data.expenses.map(draftOfExpense).filter((x) => alikeExpense(x, a.draft)).map((x) => ({ date: x.date, text: `${x.note}, ${eur(x.amount)}` })),
  };
  if (a.type === 'payout') return {
    date: a.draft.date, like: (b) => b.type === 'payout' && b.op === 'add' && alikePayout(b.draft, a.draft),
    entered: data.payouts.map((p) => draftOfPayout(p, data)).filter((x) => alikePayout(x, a.draft)).map((x) => ({ date: x.date, text: `${platformName(x.platform)}, ${eur(x.amount)}` })),
  };
  return null;
};

/** The same thing entered already within a week, or waiting on another card: easy to do when two partners record one
 *  sale, or when something was saved but the answer got lost. `twins` is how many are entered. */
export const doubled = (a: Action, data: AllData, cards: Card[] = [], replaces?: string): { warning?: string; twins: number } => {
  const k = kin(a, data);
  if (!k) return { twins: 0 };
  const near = k.entered.filter((x) => x.date >= addDays(k.date, -WEEK) && x.date <= addDays(k.date, WEEK));
  if (near.length) {
    const more = near.length > 1 ? ` There are ${near.length} of them.` : '';
    return { twins: near.length, warning: `Looks like the ${a.type} of ${dm(near[0].date)}: ${near[0].text}.${more}` };
  }
  const waits = cards.some((c) => c.state === 'open' && c.id !== replaces && k.like(c.action));
  return { twins: 0, warning: waits ? `There is another unsaved card with the same ${a.type}.` : undefined };
};
