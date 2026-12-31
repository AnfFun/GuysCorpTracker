import type { AllData } from '../data/api';
import type { DealDraft } from '../deals/dealActions';
import { addDays, kyivDateOf } from '../lib/dates';
import { dm, eur } from '../lib/format';
import { toCents } from '../lib/money';
import type { Deal } from '../lib/types';
import { gram } from './gram';
import type { Card } from './types';

const WEEK = 7;

export const draftOf = (d: Deal): DealDraft => ({ bot_id: d.bot_id, platform: d.platform, date: kyivDateOf(d.occurred_at), gold: d.gold_qty, amount: d.amount_eur });
export const alike = (a: DealDraft, b: DealDraft): boolean => a.bot_id === b.bot_id && a.platform === b.platform && a.gold === b.gold && toCents(a.amount) === toCents(b.amount);

/** The same deal entered already within a week, or waiting on another card: easy to do when two partners record one
 *  sale, or when a deal was saved but the answer got lost. `twins` is how many are entered. */
export const doubled = (d: DealDraft, data: AllData, cards: Card[] = [], replaces?: string): { warning?: string; twins: number } => {
  const near = data.deals.map(draftOf).filter((x) => alike(x, d) && x.date >= addDays(d.date, -WEEK) && x.date <= addDays(d.date, WEEK));
  if (near.length) {
    const more = near.length > 1 ? ` There are ${near.length} of them.` : '';
    return { twins: near.length, warning: `Looks like the deal of ${dm(near[0].date)}: ${gram(near[0].gold)}, ${eur(near[0].amount)}.${more}` };
  }
  const waits = cards.some((c) => c.state === 'open' && c.id !== replaces && c.action.type === 'deal' && c.action.op === 'add' && alike(c.action.draft, d));
  return { twins: 0, warning: waits ? 'There is another unsaved card with the same deal.' : undefined };
};
