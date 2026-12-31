import type { ActionCtx } from '../data/actions';
import { deletePayout, savePayout, type AllData, type PayoutReturn } from '../data/api';
import { eur } from '../lib/format';
import { KIND } from '../lib/kinds';
import { isShared, leftEur, onPlatforms, periodAt, roundEur, splitOf, sumEur, toCents, waitingShared, type Split } from '../lib/money';
import type { Expense, Payout, Platform } from '../lib/types';

/** A payout as it is entered: what was withdrawn from where, and how much of which Other expenses it returns. */
export interface PayoutDraft {
  platform: Platform;
  amount: number;
  date: string;
  note: string;
  returns: PayoutReturn[];
}

export interface PayoutPlan {
  /** The subscriptions and services it returns by itself. */
  auto: Expense[];
  /** Other spending that can be picked, oldest first; leftEur(x, payout.id) is what is left of each. */
  waiting: Expense[];
  /** What the platform holds for this payout. */
  there: number;
  /** All it gives back to whoever paid. */
  back: number;
  /** Who gets what; null without an amount, or when it would go below zero. */
  split: Split | null;
  /** Why it can't be saved yet, if it can't. */
  problem: string | null;
}

/** A saved payout as it was entered, with what it returned of the Other expenses. */
export const draftOfPayout = (p: Payout, data: AllData): PayoutDraft => ({
  platform: p.platform, amount: p.amount_eur, date: p.date, note: p.note ?? '',
  returns: data.expenses.flatMap((x) => (x.returns ?? []).filter((r) => r.payout_id === p.id).map((r) => ({ expense_id: x.id, amount_eur: r.amount_eur }))),
});

export const whatOf = (x: Expense): string => x.note || KIND[x.kind];
const byDate = (a: Expense, b: Expense) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

/** What a payout does with this data: the same for the form and for the assistant's card. `payout` is the one being
 *  edited: what it holds and returns itself counts as not taken yet. Money is compared in whole cents. */
export const payoutPlan = (d: PayoutDraft, payout: Payout | null, data: AllData): PayoutPlan => {
  const left = (x: Expense) => leftEur(x, payout?.id);
  const waiting = data.expenses.filter((x) => !isShared(x.kind) && left(x) > 0).sort(byDate);
  const picked = waiting.flatMap((x) => d.returns.filter((r) => r.expense_id === x.id).map((r) => ({ ...x, amount_eur: r.amount_eur })));
  // Subscriptions and services go back by themselves: a new payout takes those waiting up to its date; an edited one
  // keeps those it returns (unless it now comes before them), and the ones waiting go to the next payout.
  const auto = (payout ? data.expenses.filter((x) => isShared(x.kind) && x.payout_id === payout.id && x.date <= d.date) : waitingShared(data.expenses, d.date)).sort(byDate);
  // A payout being edited is taken out of the sum, so its own amount counts as still being on the platform it is from.
  const there = onPlatforms(data.deals, data.payouts.filter((p) => p.id !== payout?.id)).by[d.platform];
  const own = sumEur(auto, (x) => x.amount_eur), back = sumEur([...auto, ...picked], (x) => x.amount_eur);
  const more = (a: number) => toCents(a) > toCents(d.amount);

  const problem = (): string | null => {
    if (!(d.amount > 0)) return 'Enter the amount.';
    for (const x of picked) {
      if (!(x.amount_eur > 0)) return `Enter how much to return of ${whatOf(x)}.`;
      const rest = left(waiting.find((w) => w.id === x.id)!);
      if (toCents(x.amount_eur) > toCents(rest)) return `That's more than the ${eur(rest)} left of ${whatOf(x)}.`;
    }
    if (more(own)) return `Subscriptions and services waiting (${eur(own)}) add up to more than this payout.`;
    if (more(back)) return 'The expenses you picked add up to more than the payout.';
    return null;
  };
  return { auto, waiting, there, back, split: d.amount > 0 && !more(back) ? splitOf(d.amount, [...auto, ...picked], periodAt(data.periods, d.date)) : null, problem: problem() };
};

/** Gives the id of the saved payout. */
export async function storePayout(d: PayoutDraft, payout: Payout | null, { reload, show }: ActionCtx): Promise<string> {
  const amount = roundEur(d.amount);
  const id = await savePayout({ ...(payout && { id: payout.id }), date: d.date, amount_eur: amount, note: d.note.trim(), platform: d.platform, returns: d.returns });
  await reload();
  if (payout) show(`Payout ${eur(amount)} updated`);
  else show(`Payout ${eur(amount)} saved`, async () => {
    await deletePayout(id);
    await reload();
  });
  return id;
}

export async function removePayout(p: Payout, { reload, show }: ActionCtx): Promise<void> {
  const gone = await deletePayout(p.id);
  await reload();
  show(`Payout ${eur(p.amount_eur)} deleted`, async () => {
    await savePayout(gone);
    await reload();
  });
}
