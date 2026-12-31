import type { ActionCtx } from '../data/actions';
import { deleteRow, restoreRow, saveDeal } from '../data/api';
import { kyivDateOf, kyivMoment } from '../lib/dates';
import { eur } from '../lib/format';
import { roundEur } from '../lib/money';
import type { Deal, Platform } from '../lib/types';

/** A deal as it is entered: a Kyiv day, gold in g, and the final amount after commission. */
export interface DealDraft {
  bot_id: string;
  platform: Platform;
  date: string;
  gold: number;
  amount: number;
}

/** Why it can't be saved yet, if it can't. */
export const dealProblem = (d: DealDraft): string | null => {
  if (!(d.gold > 0)) return 'Enter how much gold the deal was for.';
  if (!(d.amount > 0)) return 'Enter the final amount after commission.';
  if (!d.bot_id) return 'Add a bot first.';
  return null;
};

/** Adds the deal, or changes `deal`, which keeps its time of day unless the date changes. */
export async function storeDeal(d: DealDraft, deal: Deal | null, { reload, show }: ActionCtx): Promise<Deal> {
  const occurred_at = deal && kyivDateOf(deal.occurred_at) === d.date ? deal.occurred_at : kyivMoment(d.date);
  const row = { bot_id: d.bot_id, occurred_at, gold_qty: d.gold, amount_eur: roundEur(d.amount), platform: d.platform };
  const saved = await saveDeal(deal ? { id: deal.id, ...row } : row);
  await reload();
  if (deal) show(`Deal of ${eur(row.amount_eur)} updated`);
  else show(`Deal of ${eur(row.amount_eur)} added`, async () => {
    await deleteRow('deals', saved.id);
    await reload();
  });
  return saved;
}

export async function removeDeal(deal: Deal, { reload, show }: ActionCtx): Promise<void> {
  const old = await deleteRow('deals', deal.id);
  await reload();
  show(`Deal of ${eur(deal.amount_eur)} deleted`, async () => {
    await restoreRow('deals', old);
    await reload();
  });
}
