import type { AllData, PayoutReturn } from '../data/api';
import { draftOfPayout, payoutPlan, whatOf, type PayoutDraft } from '../deals/payoutActions';
import { dmy, eur } from '../lib/format';
import { leftEur, roundEur, toCents } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import { platformName } from '../lib/platforms';
import type { Expense, Payout } from '../lib/types';
import { Bad, above0, fields, text, type Input } from './input';
import type { CardLine } from './types';

export const owedBy = (x: Expense, amount: number, data: AllData): string => `${nameOf(data.profiles, x.paid_by)} · ${whatOf(x)} ${eur(amount)}`;

/** Which Other expenses to return, as the model gives them; undefined when it says nothing about them. Without a sum of
 *  its own all that is left of an expense goes back. */
export const returnsOf = (o: Input, waiting: Expense[], payoutId?: string): PayoutReturn[] | undefined => {
  if (o.returns === undefined || o.returns === null) return undefined;
  if (!Array.isArray(o.returns)) throw new Bad('returns has to be a list of { id, amount_eur }; [] for none.');
  return o.returns.map((r) => {
    const f = fields(r), id = text(f, 'id'), x = waiting.find((w) => w.id === id);
    if (!x) throw new Bad(`${id ?? 'An expense without id'} is not Other spending that waits. Subscriptions and services go back by themselves.`);
    return { expense_id: x.id, amount_eur: roundEur(above0(f, 'amount_eur') ?? leftEur(x, payoutId)) };
  });
};

type Shown = [label: string, value: string][];
/** All a payout is and does, one line each; '' where there is nothing. */
const rows = (d: PayoutDraft, payout: Payout | null, data: AllData): Shown => {
  const { auto, waiting, split } = payoutPlan(d, payout, data);
  const picked = (x: Expense) => d.returns.find((r) => r.expense_id === x.id)?.amount_eur ?? 0;
  const rest = (x: Expense) => (toCents(leftEur(x, payout?.id)) - toCents(picked(x))) / 100;
  return [
    ['Platform', platformName(d.platform)], ['Amount', eur(d.amount)], ['Date', dmy(d.date)], ['Note', d.note],
    ['Returned', [...auto.map((x) => owedBy(x, x.amount_eur, data)), ...waiting.filter((x) => picked(x) > 0).map((x) => owedBy(x, picked(x), data))].join(', ')],
    ['Not returned', waiting.filter((x) => rest(x) > 0).map((x) => owedBy(x, rest(x), data)).join(', ')],
    ...ordered(data.profiles).map((p): [string, string] => [`${p.display_name} gets`, eur(split?.total[p.id] ?? 0)]),
  ];
};
const filled = (r: Shown): CardLine[] => r.filter(([, v]) => v).map(([label, now]) => ({ label, now }));

/** What a payout's card says. It is worked out when the card is made and kept with it: a saved payout has taken the
 *  expenses, and the same sum would come out differently. */
export const payoutLines = (op: 'add' | 'edit' | 'delete', d: PayoutDraft, payout: Payout | null, data: AllData): CardLine[] => {
  const now = rows(d, payout, data);
  if (op === 'add') return filled(now);
  if (op === 'delete') return filled(now.slice(0, 5)).map((l) => (l.label === 'Returned' ? { ...l, label: 'Waits again' } : l));
  const was = rows(draftOfPayout(payout!, data), payout, data);
  return now.flatMap(([label, v], i) => (was[i][1] === v ? [] : [{ label, was: was[i][1] || '—', now: v || '—' }]));
};

/** More than the platform holds: possible, and worth a second look. */
export const tooMuch = (d: PayoutDraft, payout: Payout | null, data: AllData): string | undefined => {
  const { there } = payoutPlan(d, payout, data);
  return toCents(d.amount) > toCents(there) ? `That's more than the ${eur(there)} on ${platformName(d.platform)} now.` : undefined;
};
