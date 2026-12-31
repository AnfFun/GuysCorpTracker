import { bookingProblems, rowsOf, type BookingDraft } from '../computer/bookingActions';
import type { DealDraft } from '../deals/dealActions';
import { kyivDateOf, kyivMinutes, weekStart } from '../lib/dates';
import { dm, eur, whereN } from '../lib/format';
import { clip, minutes } from '../lib/free';
import { roundEur } from '../lib/money';
import { nameOf } from '../lib/people';
import { G2G_COMMISSION_PCT, PLATFORMS } from '../lib/platforms';
import { DAY, span } from '../lib/schedule';
import type { Booking, Platform } from '../lib/types';
import { Bad, above0, answering, botBy, day, dayList, fields, lastBookable, missing, oneOf, powerUnknown, text, time, todayOf, type Input } from './input';
import { alike, doubled, draftOf } from './twins';
import type { Action, Tool, ToolAnswer, ToolEnv } from './types';

const OPS = ['add', 'edit', 'delete'] as const;
const opOf = (o: Input) => {
  const op = oneOf(o, 'op', OPS);
  if (!op) throw new Bad('Missing: op.');
  return op;
};
const need = (o: Input, keys: string[]) => {
  const no = missing(o, keys);
  if (no.length) throw new Bad(`Missing: ${no.join(', ')}. Ask the person, don't guess.`);
};

/** The open card this one corrects. */
const replaced = (o: Input, env: ToolEnv): string | undefined => {
  const id = text(o, 'replaces');
  if (!id) return undefined;
  const old = env.cards.find((c) => c.id === id);
  if (!old) throw new Bad(`There is no card ${id}.`);
  if (old.state === 'saved' || old.state === 'changed') throw new Bad(`Card ${id} is already saved. Change the saved record instead: find its id and use op edit.`);
  if (old.state !== 'open') throw new Bad(`Card ${id} no longer waits. Show a new card without replaces.`);
  return id;
};

/** The card for an action, and what the model hears about it. */
const shown = (action: Action, env: ToolEnv, replaces: string | undefined, { warning, twins, note, ...more }: { warning?: string; twins?: number; note?: string; amount_eur?: number; power_unknown_for?: string[] } = {}): ToolAnswer => {
  const card = { id: env.nextId(), action, state: 'open' as const, ...(note && { note }), ...(warning && { warning }), ...(twins && { twins }) };
  return { content: JSON.stringify({ card: card.id, shown: true, saved: false, ...(warning && { warning }), ...more }), card, ...(replaces && { replaces }) };
};

const SUMS = ['amount_eur', 'price_before_commission_eur', 'amount_usd'];
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** What arrived, in euros, from whichever amount was seen; `note` shows the working when there was any. */
const arrived = (o: Input, platform: Platform | undefined, env: ToolEnv): { amount?: number; note?: string } => {
  const given = SUMS.filter((k) => above0(o, k) !== undefined);
  if (given.length > 1) throw new Bad(`Give only one of ${given.join(', ')}.`);
  if (given[0] === 'price_before_commission_eur') {
    if (platform !== 'g2g') throw new Bad("Only G2G's commission is known here. Ask the person for the amount after commission.");
    const price = above0(o, given[0])!, amount = roundEur((price * (100 - G2G_COMMISSION_PCT)) / 100);
    return { amount, note: `${eur(price)} − ${G2G_COMMISSION_PCT}% commission = ${eur(amount)}` };
  }
  if (given[0] === 'amount_usd') {
    if (!env.usd) throw new Bad("The exchange rate couldn't be loaded. Ask the person for the amount in euros.");
    const dollars = above0(o, given[0])!, amount = roundEur(dollars * env.usd.perDollar);
    return { amount, note: `${usd.format(dollars)} × ${env.usd.perDollar} = ${eur(amount)}, ECB rate of ${dm(env.usd.date)}` };
  }
  const amount = above0(o, 'amount_eur');
  return { amount: amount === undefined ? undefined : roundEur(amount) };
};

/** The day whose exchange rate a call needs, or null when it needs none. Loading it takes a while and the tools don't
 *  wait, so whoever runs them loads it first. */
export const rateDay = (name: string, input: unknown, env: ToolEnv): string | null => {
  const o = fields(input);
  if (name !== 'propose_deal' || typeof o.amount_usd !== 'number') return null;
  try {
    const old = env.data.deals.find((d) => d.id === o.id), date = day(o, 'date') ?? (old ? kyivDateOf(old.occurred_at) : todayOf(env));
    return date <= todayOf(env) ? date : null;
  } catch {
    return null;
  }
};

const proposeDeal: Tool = (input, env) => {
  const o = fields(input), op = opOf(o), replaces = replaced(o, env), { data } = env;
  const old = op === 'add' ? null : data.deals.find((d) => d.id === text(o, 'id'));
  if (old === undefined) throw new Bad('There is no deal with this id. Find it with list_deals.');
  if (op === 'delete') return shown({ type: 'deal', op, deal: old! }, env, replaces);
  if (op === 'add') need(o, ['bot', 'platform', 'gold', ...(missing(o, SUMS).length === SUMS.length ? ['amount_eur'] : [])]);

  const active = data.bots.filter((b) => !b.archived_at), name = text(o, 'bot'), bot = name && botBy(name, active);
  if (name && !bot) throw new Bad(`There is no active bot "${name}". Active bots: ${active.map((b) => whereN(b.name)).join(', ')}.`);
  const before = old && draftOf(old), platform = oneOf<Platform>(o, 'platform', PLATFORMS.map((p) => p.id)) ?? before?.platform;
  const { amount, note } = arrived(o, platform, env);
  if (amount !== undefined && !(amount > 0)) throw new Bad('The amount has to be at least a cent.');
  const draft: DealDraft = {
    bot_id: (bot ? bot.id : before?.bot_id)!,
    platform: platform!,
    date: day(o, 'date') ?? before?.date ?? todayOf(env),
    gold: (above0(o, 'gold') ?? before?.gold)!,
    amount: amount ?? before!.amount,
  };
  if (draft.date > todayOf(env)) throw new Bad(`The date can't be in the future: today is ${todayOf(env)}.`);
  // The model hears the euros too, so that it doesn't name the dollars or the price as what arrived.
  const worked = note ? { note, amount_eur: draft.amount } : {};
  if (!old) return shown({ type: 'deal', op: 'add', deal: null, draft }, env, replaces, { ...doubled(draft, data, env.cards, replaces), ...worked });
  if (alike(draft, before!) && draft.date === before!.date) throw new Bad('Nothing changes: the deal is already like this.');
  return shown({ type: 'deal', op: 'edit', deal: old, draft }, env, replaces, worked);
};

/** The person's own booking, or a refusal. */
const own = (o: Input, env: ToolEnv): Booking => {
  const b = env.data.bookings.find((x) => x.id === text(o, 'id'));
  if (!b) throw new Bad('There is no booking with this id. Find it with list_bookings.');
  if (b.profile_id !== env.me.id) throw new Bad(`This booking is ${nameOf(env.data.profiles, b.profile_id)}'s: only they can change it.`);
  return b;
};

const proposeBooking: Tool = (input, env) => {
  const o = fields(input), op = opOf(o), replaces = replaced(o, env), booking = op === 'add' ? null : own(o, env), { data, me, now, power } = env;
  if (op === 'delete') return shown({ type: 'booking', op, booking: booking! }, env, replaces);
  if (op === 'add') need(o, ['dates', 'from', 'to']);

  const dates = dayList(o, 'dates') ?? [kyivDateOf(booking!.starts_at)], last = lastBookable(env);
  if (!dates.length) throw new Bad('Missing: dates. Ask the person, don\'t guess.');
  if (booking && dates.length > 1) throw new Bad('A booking moves to one day: give one date.');
  if (weekStart(dates[0]) !== weekStart(dates.at(-1)!)) throw new Bad('The days of one card have to be in one week, Monday to Sunday: show a card for each week.');
  if (dates.at(-1)! > last) throw new Bad(`The computer is booked only until ${last}, the end of next week.`);
  const from = time(o, 'from') ?? kyivMinutes(booking!.starts_at), to = time(o, 'to');
  const len = to === undefined ? minutes(booking!) : to > from ? to - from : to + DAY - from;
  const draft: BookingDraft = { dates, from, len }, rows = rowsOf(draft);

  const wrong = bookingProblems(draft, booking, { bookings: data.bookings, profiles: data.profiles, meId: me.id, now }).map((p) => `${p.date}: ${p.text}`);
  if (!wrong.length && Date.parse(rows[0].ends_at) <= now) wrong.push(`${dates[0]}: This time has already passed.`);
  if (wrong.length) throw new Bad(`${wrong.join(' ')} find_free_time shows what is free.`);
  if (booking && rows[0].starts_at === new Date(booking.starts_at).toISOString() && rows[0].ends_at === new Date(booking.ends_at).toISOString()) throw new Bad('Nothing changes: the booking is already like this.');

  const dark = rows.flatMap((t) => clip(power?.cuts ?? [], t)).map((c) => `${dates.length > 1 ? `${dm(kyivDateOf(c.starts_at))} ` : ''}${span(c)}`).join(', ');
  const unknown = powerUnknown(dates, env);
  const more = { warning: dark ? `There is a power cut in this time: ${dark}.` : undefined, ...(unknown.length && { power_unknown_for: unknown }) };
  return shown(booking ? { type: 'booking', op: 'edit', booking, draft } : { type: 'booking', op: 'add', booking: null, draft }, env, replaces, more);
};

/** The tools that act. They only make a card: a person's press saves it (see saveCard). */
export const PROPOSE: Record<string, Tool> = { propose_deal: answering(proposeDeal), propose_booking: answering(proposeBooking) };
