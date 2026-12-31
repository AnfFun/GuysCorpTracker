import { clock, removeBooking, storeBooking } from '../computer/bookingActions';
import { undoing, type ActionCtx } from '../data/actions';
import type { AllData } from '../data/api';
import { removeDeal, storeDeal } from '../deals/dealActions';
import { removeExpense, settled, storeExpense, type ExpenseDraft } from '../deals/expenseActions';
import { draftOfPayout, removePayout, storePayout } from '../deals/payoutActions';
import { kyivDateOf } from '../lib/dates';
import { dm, dmy, eur, whereN } from '../lib/format';
import { KIND } from '../lib/kinds';
import { nameOf } from '../lib/people';
import { platformName } from '../lib/platforms';
import { hm, span, weekday } from '../lib/schedule';
import type { Booking, Deal } from '../lib/types';
import { gram } from './gram';
import { payoutLines } from './payouts';
import { doubled, draftOfExpense } from './twins';
import type { Card, CardLine } from './types';

export interface CardText {
  title: string;
  lines: CardLine[];
  button: string;
}

type Shown = [label: string, value: string][];
const plain = (rows: Shown): CardLine[] => rows.map(([label, now]) => ({ label, now }));
/** Only the lines that differ. */
const changed = (was: Shown, now: Shown): CardLine[] =>
  now.flatMap(([label, value], i) => (was[i][1] === value ? [] : [{ label, was: was[i][1], now: value }]));

const dealRows = (d: { bot_id: string; platform: Deal['platform']; date: string; gold: number; amount: number }, data: AllData): Shown => [
  ['Bot', whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? 'Unknown')], ['Platform', platformName(d.platform)],
  ['Date', dmy(d.date)], ['Gold', gram(d.gold)], ['Final amount', eur(d.amount)],
];
const ofDeal = (d: Deal) => ({ bot_id: d.bot_id, platform: d.platform, date: kyivDateOf(d.occurred_at), gold: d.gold_qty, amount: d.amount_eur });
const expenseRows = (d: ExpenseDraft, data: AllData): Shown => [
  ['What for', d.note], ['Amount', eur(d.amount)], ['Date', dmy(d.date)], ['Type', KIND[d.kind]], ['Paid by', nameOf(data.profiles, d.paid_by)],
];
const PAYOUT = { add: ['New payout', 'Save payout'], edit: ['Edit payout', 'Save payout'], delete: ['Delete payout', 'Delete'] } as const;
const dayName = (d: string) => `${weekday(d)} ${dm(d)}`;
const bookingRows = (b: Booking): Shown => [['Day', dayName(kyivDateOf(b.starts_at))], ['Time', span(b)]];

/** What a card says: every field of something new or deleted, and of a change only what changes. */
export const cardText = ({ action: a }: Card, data: AllData): CardText => {
  if (a.type === 'deal') {
    if (a.op === 'add') return { title: 'New deal', button: 'Add deal', lines: plain(dealRows(a.draft, data)) };
    const was = dealRows(ofDeal(a.deal), data);
    if (a.op === 'edit') return { title: 'Edit deal', button: 'Save deal', lines: changed(was, dealRows(a.draft, data)) };
    return { title: 'Delete deal', button: 'Delete', lines: plain(was) };
  }
  if (a.type === 'expense') {
    if (a.op === 'add') return { title: 'New expense', button: 'Add expense', lines: plain(expenseRows(a.draft, data)) };
    const was = expenseRows(draftOfExpense(a.expense), data);
    if (a.op === 'edit') return { title: 'Edit expense', button: 'Save expense', lines: changed(was, expenseRows(a.draft, data)) };
    return { title: 'Delete expense', button: 'Delete', lines: plain(was) };
  }
  if (a.type === 'payout') return { title: PAYOUT[a.op][0], button: PAYOUT[a.op][1], lines: a.lines };
  if (a.op === 'delete') return { title: 'Delete the booking', button: 'Delete', lines: plain(bookingRows(a.booking)) };
  const { dates, from, len } = a.draft, hours = `${clock(from)}–${clock(from + len)}`;
  if (a.op === 'edit') return { title: 'Move the booking', button: 'Save', lines: changed(bookingRows(a.booking), [['Day', dayName(dates[0])], ['Time', hours]]) };
  return {
    title: 'Book the computer', button: dates.length > 1 ? `Book ${dates.length} days` : 'Book',
    lines: plain([[dates.length > 1 ? 'Days' : 'Day', dates.map(dayName).join(', ')], ['Time', `${hours}, ${hm(len)}`]]),
  };
};

const sameTime = (a: string, b: string) => Date.parse(a) === Date.parse(b);

/** Why a card must not be saved any more: the row it changes is no longer what it was when the card was made. */
export const staleReason = ({ action: a }: Card, data: AllData): string | null => {
  if (a.op === 'add') return null;
  if (a.type === 'deal') {
    const d = data.deals.find((x) => x.id === a.deal.id), o = a.deal;
    if (!d) return 'This deal was deleted in the meantime.';
    const same = d.bot_id === o.bot_id && d.platform === o.platform && sameTime(d.occurred_at, o.occurred_at) && d.gold_qty === o.gold_qty && d.amount_eur === o.amount_eur;
    return same ? null : 'This deal was changed in the meantime.';
  }
  if (a.type === 'expense') {
    const x = data.expenses.find((e) => e.id === a.expense.id), o = a.expense;
    if (!x) return 'This expense was deleted in the meantime.';
    if (settled(x)) return 'A payout has returned this expense in the meantime.';
    return x.note === o.note && x.date === o.date && x.kind === o.kind && x.paid_by === o.paid_by && x.amount_eur === o.amount_eur ? null : 'This expense was changed in the meantime.';
  }
  if (a.type === 'payout') {
    const p = data.payouts.find((x) => x.id === a.payout.id), o = a.payout;
    if (!p) return 'This payout was deleted in the meantime.';
    return p.platform === o.platform && p.date === o.date && p.amount_eur === o.amount_eur && (p.note ?? '') === (o.note ?? '') ? null : 'This payout was changed in the meantime.';
  }
  const b = data.bookings.find((x) => x.id === a.booking.id);
  if (!b) return 'This booking was deleted in the meantime.';
  return sameTime(b.starts_at, a.booking.starts_at) && sameTime(b.ends_at, a.booking.ends_at) ? null : 'This booking was changed in the meantime.';
};

const perform = async ({ action: a }: Card, ctx: ActionCtx): Promise<void> => {
  if (a.type === 'deal') await (a.op === 'delete' ? removeDeal(a.deal, ctx) : storeDeal(a.draft, a.deal, ctx));
  else if (a.type === 'expense') await (a.op === 'delete' ? removeExpense(a.expense, ctx) : storeExpense(a.draft, a.expense, ctx));
  else if (a.type === 'payout') await (a.op === 'delete' ? removePayout(a.payout, ctx) : storePayout(a.draft, a.payout, ctx));
  else await (a.op === 'delete' ? removeBooking(a.booking, ctx) : storeBooking(a.draft, a.booking, ctx));
};

/** Cards being saved right now. The card's own state comes back a render later, too late for the second of two quick taps. */
const saving = new Set<string>();

/** What the card's button does: saves through the same functions as the forms. `set` changes the card where it is kept. */
export async function saveCard(card: Card, ctx: ActionCtx & { data: AllData }, set: (patch: Partial<Card>) => void): Promise<void> {
  if (card.state !== 'open' || saving.has(card.id)) return;
  saving.add(card.id);
  set({ state: 'saving', error: undefined });
  try {
    // First a look at what the others did while the card waited, and at what an earlier press may have done unheard.
    const a = card.action;
    if (a.op !== 'add' || a.type !== 'booking') {
      const now = (await ctx.reload()) ?? ctx.data, why = staleReason(card, now);
      if (why) return set({ state: 'open', error: why });
      const { warning, twins } = doubled(a, now);
      // One more of the same than the person was told of: they press again if it is a second one indeed.
      if (twins > (card.twins ?? 0)) return set({ state: 'open', warning, twins });
      if (a.type === 'payout') {
        // Another expense, or one returned: the split they looked at is not the one that would be saved.
        const lines = payoutLines(a.op, a.op === 'delete' ? draftOfPayout(a.payout, now) : a.draft, a.payout, now);
        if (JSON.stringify(lines) !== JSON.stringify(a.lines)) return set({ state: 'open', action: { ...a, lines }, error: 'What this payout does has changed in the meantime. Look at it again, and press once more.' });
      }
    }
    await perform(card, {
      reload: ctx.reload,
      show: undoing(ctx.show, () => set({ state: 'undone' })),
    });
    set({ state: 'saved' });
  } catch (e) {
    set({ state: 'open', error: e instanceof Error ? e.message : String(e) });
  } finally {
    saving.delete(card.id);
  }
}

