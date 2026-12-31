import { bookingProblems, rowsOf, type BookingDraft } from '../computer/bookingActions';
import type { DealDraft } from '../deals/dealActions';
import { expenseProblem, settled, type ExpenseDraft } from '../deals/expenseActions';
import { draftOfPayout, payoutPlan, whatOf, type PayoutDraft } from '../deals/payoutActions';
import { kyivDateOf, kyivMinutes, weekStart } from '../lib/dates';
import { dm, eur, whereN } from '../lib/format';
import { clip, minutes } from '../lib/free';
import { leftEur, roundEur, toCents } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import { PLATFORMS } from '../lib/platforms';
import { DAY, span } from '../lib/schedule';
import { botProblem, profileProblem, sharesProblem } from '../settings/settingsActions';
import type { Booking, ExpenseKind, Platform, Slug } from '../lib/types';
import { Bad, above0, answering, botBy, day, dayList, fields, lastBookable, missing, oneOf, powerUnknown, text, time, todayOf, type Input } from './input';
import { LONGEST_NOTE } from './noteActions';
import { sameBot, sameShares, sharesNow } from './cards';
import { payoutLines, returnsOf, tooMuch } from './payouts';
import { alike, doubled, draftOf, draftOfExpense } from './twins';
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
const shown = (action: Action, env: ToolEnv, replaces: string | undefined, { warning, twins, ...more }: { warning?: string; twins?: number; power_unknown_for?: string[] } = {}): ToolAnswer => {
  const card = { id: env.nextId(), action, state: 'open' as const, ...(warning && { warning }), ...(twins && { twins }) };
  return { content: JSON.stringify({ card: card.id, shown: true, saved: false, ...(warning && { warning }), ...more }), card, ...(replaces && { replaces }) };
};

/** A sum of at least a cent, if one is given. */
const euros = (o: Input): number | undefined => {
  const v = above0(o, 'amount_eur');
  if (v !== undefined && !(roundEur(v) > 0)) throw new Bad('amount_eur has to be at least a cent.');
  return v === undefined ? undefined : roundEur(v);
};
const pastDay = (d: string, env: ToolEnv): string => {
  if (d > todayOf(env)) throw new Bad(`The date can't be in the future: today is ${todayOf(env)}.`);
  return d;
};

const proposeDeal: Tool = (input, env) => {
  const o = fields(input), op = opOf(o), replaces = replaced(o, env), { data } = env;
  const old = op === 'add' ? null : data.deals.find((d) => d.id === text(o, 'id'));
  if (old === undefined) throw new Bad('There is no deal with this id. Find it with list_deals.');
  if (op === 'delete') return shown({ type: 'deal', op, deal: old! }, env, replaces);
  if (op === 'add') need(o, ['bot', 'platform', 'gold', 'amount_eur']);

  const active = data.bots.filter((b) => !b.archived_at), name = text(o, 'bot'), bot = name && botBy(name, active);
  if (name && !bot) throw new Bad(`There is no active bot "${name}". Active bots: ${active.map((b) => whereN(b.name)).join(', ')}.`);
  const before = old && draftOf(old);
  const draft: DealDraft = {
    bot_id: (bot ? bot.id : before?.bot_id)!,
    platform: (oneOf<Platform>(o, 'platform', PLATFORMS.map((p) => p.id)) ?? before?.platform)!,
    date: pastDay(day(o, 'date') ?? before?.date ?? todayOf(env), env),
    gold: (above0(o, 'gold') ?? before?.gold)!,
    amount: euros(o) ?? before!.amount,
  };
  if (!old) {
    const action = { type: 'deal', op: 'add', deal: null, draft } as const;
    return shown(action, env, replaces, doubled(action, data, env.cards, replaces));
  }
  if (alike(draft, before!) && draft.date === before!.date) throw new Bad('Nothing changes: the deal is already like this.');
  return shown({ type: 'deal', op: 'edit', deal: old, draft }, env, replaces);
};

const proposeExpense: Tool = (input, env) => {
  const o = fields(input), op = opOf(o), replaces = replaced(o, env), { data, me } = env;
  const old = op === 'add' ? null : data.expenses.find((x) => x.id === text(o, 'id'));
  if (old === undefined) throw new Bad('There is no expense with this id. Find it with list_expenses.');
  if (old && settled(old)) throw new Bad("A payout has already returned this expense, or a part of it: it can't be changed or deleted.");
  if (op === 'delete') return shown({ type: 'expense', op, expense: old! }, env, replaces);
  if (op === 'add') need(o, ['what', 'amount_eur', 'kind']);

  const before = old && draftOfExpense(old), who = oneOf<Slug>(o, 'paid_by', ['vlad', 'max', 'bogdan']);
  const draft: ExpenseDraft = {
    note: (text(o, 'what') ?? before!.note).trim(),
    amount: euros(o) ?? before!.amount,
    date: pastDay(day(o, 'date') ?? before?.date ?? todayOf(env), env),
    kind: oneOf<ExpenseKind>(o, 'kind', ['sub', 'services', 'other']) ?? before!.kind,
    paid_by: who ? data.profiles.find((p) => p.slug === who)!.id : before?.paid_by ?? me.id,
  };
  const wrong = expenseProblem(draft);
  if (wrong) throw new Bad(wrong);
  if (!old) {
    const action = { type: 'expense', op: 'add', expense: null, draft } as const;
    return shown(action, env, replaces, doubled(action, data, env.cards, replaces));
  }
  if (JSON.stringify(draft) === JSON.stringify(before)) throw new Bad('Nothing changes: the expense is already like this.');
  return shown({ type: 'expense', op: 'edit', expense: old, draft }, env, replaces);
};

/** What only Vlad does on the site, he alone does here. */
const onlyOwner = (env: ToolEnv, what: string) => {
  if (!env.me.is_owner) throw new Bad(`Only ${env.data.profiles.find((p) => p.is_owner)?.display_name ?? 'the owner'} can ${what}. Tell the person so.`);
};

const proposePayout: Tool = (input, env) => {
  onlyOwner(env, 'record, change or delete payouts');
  const o = fields(input), op = opOf(o), replaces = replaced(o, env), { data } = env;
  const old = op === 'add' ? null : data.payouts.find((p) => p.id === text(o, 'id'));
  if (old === undefined) throw new Bad('There is no payout with this id. Find it with list_payouts.');
  if (op === 'delete') return shown({ type: 'payout', op, payout: old!, lines: payoutLines('delete', draftOfPayout(old!, data), old!, data) }, env, replaces);
  if (op === 'add') need(o, ['platform', 'amount_eur']);

  const before = old && draftOfPayout(old, data);
  const draft: PayoutDraft = {
    platform: (oneOf<Platform>(o, 'platform', PLATFORMS.map((p) => p.id)) ?? before?.platform)!,
    amount: euros(o) ?? before!.amount,
    date: pastDay(day(o, 'date') ?? before?.date ?? todayOf(env), env),
    note: (text(o, 'note') ?? before?.note ?? '').trim(),
    returns: before?.returns ?? [],
  };
  const { waiting } = payoutPlan(draft, old, data), picked = returnsOf(o, waiting, old?.id);
  if (!old && !picked && waiting.length) {
    const list = waiting.map((x) => `${x.id}: ${dm(x.date)} · ${nameOf(data.profiles, x.paid_by)} · ${whatOf(x)} · ${eur(leftEur(x))} left`).join('; ');
    throw new Bad(`Other spending waits to be returned. Name each to the person with its sum, ask which to return and how much, and call again with returns ([] for none). ${list}.`);
  }
  if (picked) draft.returns = picked;
  const { problem } = payoutPlan(draft, old, data), lines = payoutLines(op, draft, old, data);
  if (problem) throw new Bad(problem);
  const over = tooMuch(draft, old, data);
  if (!old) {
    const action = { type: 'payout', op: 'add', payout: null, draft, lines } as const, { warning, twins } = doubled(action, data, env.cards, replaces);
    return shown(action, env, replaces, { twins, warning: [over, warning].filter(Boolean).join(' ') || undefined });
  }
  if (!lines.length) throw new Bad('Nothing changes: the payout is already like this.');
  return shown({ type: 'payout', op: 'edit', payout: old, draft, lines }, env, replaces, { warning: toCents(draft.amount) > toCents(old.amount_eur) || draft.platform !== old.platform ? over : undefined });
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

const REGION: Record<string, string> = { eu: 'Europe', us: 'America', na: 'America' };
const title = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();
/** The name as bots are entered: "EU-PVP-Horde", which the site shows, is Horde-PvP-Europe. */
const entered = (name: string): string => {
  const m = /^(eu|us|na)-(pvp|pve)-(\w+)$/i.exec(name.trim());
  return m ? `${title(m[3])}-${m[2].toLowerCase() === 'pvp' ? 'PvP' : 'PvE'}-${REGION[m[1].toLowerCase()]}` : name.trim();
};

const proposeBot: Tool = (input, env) => {
  const o = fields(input), op = oneOf(o, 'op', ['add', 'archive'] as const), replaces = replaced(o, env), { data } = env;
  if (!op) throw new Bad('Missing: op.');
  const active = data.bots.filter((b) => !b.archived_at);
  if (op === 'archive') {
    need(o, ['bot']);
    const bot = botBy(text(o, 'bot')!, active);
    if (!bot) throw new Bad(`There is no active bot "${text(o, 'bot')}". Active bots: ${active.map((b) => whereN(b.name)).join(', ')}.`);
    return shown({ type: 'bot', op, bot }, env, replaces);
  }
  need(o, ['name']);
  const draft = { name: entered(text(o, 'name')!), vm: (text(o, 'vm') ?? '').trim() }, wrong = botProblem(draft, data);
  if (wrong) throw new Bad(wrong);
  const same = data.bots.filter((b) => sameBot(b.name, draft.name));
  if (same.some((b) => !b.archived_at)) throw new Bad(`There is already a bot ${whereN(draft.name)}.`);
  return shown({ type: 'bot', op, bot: null, draft }, env, replaces, { warning: same.length ? 'There was a bot with this name. It is archived, and its deals stay with it.' : undefined });
};

const proposeShares: Tool = (input, env) => {
  onlyOwner(env, 'change the shares');
  const o = fields(input), replaces = replaced(o, env);
  need(o, ['vlad', 'max', 'bogdan']);
  const draft = Object.fromEntries(ordered(env.data.profiles).map((p) => {
    if (typeof o[p.slug] !== 'number') throw new Bad(`${p.slug} has to be a number, the percentage.`);
    return [p.id, o[p.slug] as number];
  }));
  const wrong = sharesProblem(draft), was = sharesNow(env.data);
  if (wrong) throw new Bad(wrong);
  if (sameShares(was, draft)) throw new Bad('Nothing changes: these are the shares now.');
  return shown({ type: 'shares', op: 'edit', was, draft }, env, replaces);
};

const proposeProfile: Tool = (input, env) => {
  const o = fields(input), replaces = replaced(o, env), { me } = env, name = text(o, 'name'), initial = text(o, 'initial');
  if (name === undefined && initial === undefined) throw new Bad("Missing: name or initial. Ask the person, don't guess.");
  const draft = { name: (name ?? me.display_name).trim(), initial: (initial ?? me.initial).trim().toUpperCase() }, wrong = profileProblem(draft);
  if (wrong) throw new Bad(wrong);
  if (draft.name === me.display_name && draft.initial === me.initial) throw new Bad('Nothing changes: the profile is already like this.');
  return shown({ type: 'profile', op: 'edit', profile: me, draft }, env, replaces);
};

const SLUGS = ['vlad', 'max', 'bogdan'] as const;
const proposeMessage: Tool = (input, env) => {
  const o = fields(input), replaces = replaced(o, env), { data, me } = env, to = o.to;
  if (!Array.isArray(to) || !to.length) throw new Bad("Missing: to. Ask the person who it is for, don't guess.");
  const wrong = to.find((s) => !SLUGS.includes(s));
  if (wrong !== undefined) throw new Bad(`to has to be a list of: ${SLUGS.join(', ')}.`);
  if (to.includes(me.slug)) throw new Bad('Nobody writes to themselves: leave the person asking out of to.');
  const body = (text(o, 'text') ?? '').trim();
  if (!body) throw new Bad("Missing: text. Ask the person what to write, don't guess.");
  if (body.length > LONGEST_NOTE) throw new Bad(`A message has at most ${LONGEST_NOTE} letters, and this one has ${body.length}.`);
  return shown({ type: 'message', op: 'send', draft: { to: ordered(data.profiles).filter((p) => to.includes(p.slug)).map((p) => p.id), text: body } }, env, replaces);
};

/** The tools that act. They only make a card: a person's press saves it (see saveCard). */
export const PROPOSE: Record<string, Tool> = { propose_deal: answering(proposeDeal), propose_expense: answering(proposeExpense), propose_payout: answering(proposePayout), propose_booking: answering(proposeBooking), propose_bot: answering(proposeBot),
  propose_shares: answering(proposeShares), propose_profile: answering(proposeProfile), propose_message: answering(proposeMessage) };
