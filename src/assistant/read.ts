import { addDays, kyivAt, kyivDateOf, kyivTimeOf, weekStart } from '../lib/dates';
import { dealTotals, expenseTotal, less, myShareNow, periodSummary, type PeriodSummary } from '../lib/figures';
import { eur, whereN } from '../lib/format';
import { gaps, minutes, soon } from '../lib/free';
import { currentPeriod, dealShare, doneDeals, invested, isShared, leftEur, onPlatforms, payoutBreakdown, roundEur, sumEur, toCents, waitingShared } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import { inRange, type Range } from '../lib/period';
import { PLATFORMS, platformName } from '../lib/platforms';
import { payoutPlan, type PayoutDraft } from '../deals/payoutActions';
import { KIND } from '../lib/kinds';
import { DAY, during, type Times } from '../lib/schedule';
import type { Deal, Expense, ExpenseKind, Platform, Slug } from '../lib/types';
import { Bad, above0, answering, botBy, day, fields, lastBookable, missing, oneOf, powerUnknown, text, time, todayOf, type Input } from './input';
import { owedBy, returnsOf } from './payouts';
import { balanceTable, computerTable, dealsTable, expensesTable, freeTable, notesTable, payoutsTable, previewTable, summaryTable } from './tables';
import type { Table, Tool, ToolAnswer, ToolEnv } from './types';

const LONGEST = 50;
const PLATFORM_IDS = PLATFORMS.map((p) => p.id);

/** What Claude reads, and the same as a table for the person. */
const answer = (o: object, env: ToolEnv, table?: Table): ToolAnswer => ({ content: JSON.stringify(env.stale ? { ...o, stale: true } : o), ...(table && { table }) });
const range = (o: Input, from = 'from', to = 'to'): Range => {
  const r = { from: day(o, from) ?? null, to: day(o, to) ?? null };
  if (r.from && r.to && r.from > r.to) throw new Bad(`${from} is after ${to}.`);
  return r;
};
/** The first rows of a long list, and how many are left out. */
const cut = <T>(name: string, rows: T[]) => ({ [name]: rows.slice(0, LONGEST), ...(rows.length > LONGEST && { more: rows.length - LONGEST }) });
const what = (x: Expense) => x.note || x.kind;

const SORT = ['newest', 'oldest', 'largest', 'smallest'] as const;
type Sort = (typeof SORT)[number];
const LIMITED: Record<Sort, string> = { newest: 'latest', oldest: 'first', largest: 'largest', smallest: 'smallest' };

/** Picks out what was asked for: these very records, or the last, largest… so many. Everything after this, the totals and
 *  the table, is about the picked ones only. `said` names the choice for the person. */
const pick = <T extends { id: string; amount_eur: number }>(o: Input, list: T[], when: (x: T) => string): { list: T[]; said?: string } => {
  const sort = oneOf<Sort>(o, 'sort', SORT) ?? 'newest', limit = o.limit ?? undefined;
  if (limit !== undefined && !(typeof limit === 'number' && Number.isInteger(limit) && limit > 0)) throw new Bad('limit has to be a whole number above 0.');
  const ids = o.ids ?? undefined;
  if (ids !== undefined && !Array.isArray(ids)) throw new Bad('ids has to be a list of ids.');
  const lost = (ids as unknown[] | undefined)?.filter((id) => !list.some((x) => x.id === id)) ?? [];
  if (lost.length) throw new Bad(`Not among those that match: ${lost.join(', ')}.`);
  const by: Record<Sort, (a: T, b: T) => number> = {
    newest: (a, b) => when(b).localeCompare(when(a)), oldest: (a, b) => when(a).localeCompare(when(b)),
    largest: (a, b) => b.amount_eur - a.amount_eur || by.newest(a, b), smallest: (a, b) => a.amount_eur - b.amount_eur || by.newest(a, b),
  };
  const all = list.filter((x) => !ids || ids.includes(x.id)).sort(by[sort]), cut = limit !== undefined && limit < all.length;
  return { list: cut ? all.slice(0, limit) : all, said: [ids && 'picked out', cut ? `${LIMITED[sort]} ${limit}` : sort !== 'newest' && `${LIMITED[sort]} first`].filter(Boolean).join(', ') || undefined };
};
export const sums = <T>(list: T[], of: (x: T) => string, eur: (x: T) => number): Record<string, number> =>
  Object.fromEntries([...new Set(list.map(of))].map((k) => [k, sumEur(list.filter((x) => of(x) === k), eur)]));

const overview: Tool = (_input, env) => {
  const { data, me } = env, today = todayOf(env), people = ordered(data.profiles);
  const t = onPlatforms(data.deals, data.payouts), cur = currentPeriod(data.periods, today);
  const inProgress = data.deals.filter((d) => d.status === 'in_progress'), put = invested(data.expenses);
  const returned = waitingShared(data.expenses, today), owed = data.expenses.filter((x) => !isShared(x.kind) && leftEur(x) > 0);
  const table = balanceTable({
    total: t.balance, platforms: PLATFORMS.map((p) => ({ name: p.name, eur: t.by[p.id] })), inProgress: sumEur(inProgress, (d) => d.amount_eur), returned, owed,
    partners: people.map((p) => ({ name: p.display_name, pct: cur?.parts[p.id] ?? 0, now: myShareNow(data, p.id, today), invested: put[p.id] ?? 0 })),
  }, data);
  return answer({
    asking: { name: me.display_name, owner: me.is_owner },
    today,
    bots: data.bots.filter((b) => !b.archived_at).map((b) => whereN(b.name)),
    shares_pct: Object.fromEntries(people.map((p) => [p.display_name, cur?.parts[p.id] ?? 0])),
    on_platforms_eur: { ...Object.fromEntries(PLATFORMS.map((p) => [p.name, t.by[p.id]])), total: t.balance },
    ...(inProgress.length && { in_progress_not_counted_eur: sumEur(inProgress, (d) => d.amount_eur) }),
    share_now_eur: Object.fromEntries(people.map((p) => [p.display_name, myShareNow(data, p.id, today)])),
    share_now_is: 'the percentage of the total after the shared costs waiting to be returned are taken off, plus the shared costs this partner paid. Not a plain percentage of the total.',
    returned_by_the_next_payout: returned.map((x) => ({ id: x.id, date: x.date, paid_by: nameOf(data.profiles, x.paid_by), what: what(x), amount_eur: x.amount_eur })),
    invested_eur: Object.fromEntries(people.map((p) => [p.display_name, put[p.id] ?? 0])),
    other_spending_to_return: owed.map((x) => ({ id: x.id, date: x.date, paid_by: nameOf(data.profiles, x.paid_by), what: what(x), left_eur: leftEur(x) })),
  }, env, table);
};

const deals: Tool = (input, env) => {
  const o = fields(input), { data, me } = env, r = range(o);
  const platform = oneOf<Platform>(o, 'platform', PLATFORM_IDS), name = text(o, 'bot'), bot = name && botBy(name, data.bots);
  if (name && !bot) throw new Bad(`There is no bot "${name}". Bots: ${data.bots.map((b) => whereN(b.name)).join(', ')}.`);
  const { list, said } = pick(o, data.deals
    .filter((d) => (!bot || d.bot_id === bot.id) && (!platform || d.platform === platform) && inRange(kyivDateOf(d.occurred_at), r)), (d) => d.occurred_at);
  const botOf = (d: Deal) => whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? '');
  const t = dealTotals(list, data.periods, me.id);
  return answer({
    totals: { deals: t.count, gold: t.gold, amount_eur: t.amount, your_share_eur: t.mine, average_eur_per_gram: t.perGram === null ? null : Number(t.perGram.toFixed(4)),
      average_deal_eur: t.count ? Number((t.amount / t.count).toFixed(2)) : null, by_bot_eur: sums(list, botOf, (d) => d.amount_eur), by_platform_eur: sums(list, (d) => platformName(d.platform), (d) => d.amount_eur),
    },
    ...cut('deals', list.map((d) => ({
      id: d.id, date: kyivDateOf(d.occurred_at), bot: botOf(d), platform: platformName(d.platform),
      gold: d.gold_qty, amount_eur: d.amount_eur, your_share_eur: dealShare(d, data.periods, me.id), ...(d.status === 'in_progress' && { status: 'in progress' }),
    }))),
  }, env, dealsTable(list, data, me, r, bot ? whereN(bot.name) : undefined, platform && platformName(platform), said));
};

const status = (x: Expense): string => {
  if (isShared(x.kind)) return x.payout_id ? 'returned' : 'waiting';
  const left = leftEur(x);
  return left <= 0 ? 'returned' : left < x.amount_eur ? `partly returned, ${eur(left)} left` : 'waiting';
};

const expenses: Tool = (input, env) => {
  const o = fields(input), { data } = env, r = range(o);
  const kind = oneOf<ExpenseKind>(o, 'kind', ['sub', 'services', 'other']), who = oneOf<Slug>(o, 'paid_by', ['vlad', 'max', 'bogdan']);
  const payer = who && data.profiles.find((p) => p.slug === who)?.id;
  const { list, said } = pick(o, data.expenses.filter((x) => (!kind || x.kind === kind) && (!who || x.paid_by === payer) && inRange(x.date, r)), (x) => x.date);
  return answer({
    total_eur: expenseTotal(list),
    ...cut('expenses', list.map((x) => ({ id: x.id, date: x.date, what: what(x), kind: x.kind, amount_eur: x.amount_eur, paid_by: nameOf(data.profiles, x.paid_by), status: status(x) }))),
  }, env, expensesTable(list, data, r, kind && KIND[kind], payer && nameOf(data.profiles, payer), said));
};

const payouts: Tool = (input, env) => {
  const o = fields(input), { data } = env, r = range(o), platform = oneOf<Platform>(o, 'platform', PLATFORM_IDS);
  const { list, said } = pick(o, data.payouts.filter((p) => (!platform || p.platform === platform) && inRange(p.date, r)), (p) => p.date);
  return answer({
    total_eur: sumEur(list, (p) => p.amount_eur),
    ...cut('payouts', list.map((p) => {
      const s = payoutBreakdown(p, data.expenses, data.periods);
      return {
        id: p.id, date: p.date, platform: platformName(p.platform), amount_eur: p.amount_eur, ...(p.note && { note: p.note }),
        returned: s.returned.map((x) => `${nameOf(data.profiles, x.paid_by)}: ${what(x)} ${eur(x.amount_eur)}`),
        got_eur: Object.fromEntries(ordered(data.profiles).map((q) => [q.display_name, s.total[q.id] ?? 0])),
      };
    })),
  }, env, payoutsTable(list, data, r, platform && platformName(platform), said));
};

const preview: Tool = (input, env) => {
  const o = fields(input), no = missing(o, ['platform', 'amount_eur']), { data } = env;
  if (no.length) throw new Bad(`Missing: ${no.join(', ')}.`);
  const d: PayoutDraft = { platform: oneOf<Platform>(o, 'platform', PLATFORM_IDS)!, amount: roundEur(above0(o, 'amount_eur')!), date: day(o, 'date') ?? todayOf(env), note: '', returns: [] };
  const { waiting } = payoutPlan(d, null, data);
  d.returns = returnsOf(o, waiting) ?? [];
  const p = payoutPlan(d, null, data);
  if (p.problem) throw new Bad(p.problem);
  const picked = d.returns.map((r) => ({ ...waiting.find((x) => x.id === r.expense_id)!, amount_eur: r.amount_eur })), gives = (x: Expense) => owedBy(x, x.amount_eur, data);
  return answer({
    gets_eur: Object.fromEntries(ordered(data.profiles).map((q) => [q.display_name, p.split!.total[q.id] ?? 0])),
    returned_by_itself: p.auto.map(gives), ...(picked.length && { returned_as_asked: picked.map(gives) }),
    other_spending_waiting: waiting.map((x) => ({ id: x.id, date: x.date, paid_by: nameOf(data.profiles, x.paid_by), what: what(x), left_eur: leftEur(x) })),
    on_platform_eur: p.there, left_on_platform_eur: (toCents(p.there) - toCents(d.amount)) / 100,
  }, env, previewTable(d, p, picked, data));
};

export const inWords = (s: PeriodSummary) => ({ income_eur: s.income, expenses_eur: s.expenses, paid_out_eur: s.paidOut, deals: s.deals, gold: s.gold });

const summary: Tool = (input, env) => {
  const o = fields(input), r = range(o), other = range(o, 'compare_from', 'compare_to'), s = periodSummary(env.data, r);
  const against = other.from || other.to ? periodSummary(env.data, other) : null;
  return answer({
    period: { ...r, ...inWords(s) },
    ...(against && { compared_with: { ...other, ...inWords(against) }, difference: inWords(less(s, against)) }),
  }, env, summaryTable({ range: r, sum: s }, against && { range: other, sum: against }, doneDeals(env.data.deals), env.data, env.me));
};

const hours = (t: Times) => ({ date: kyivDateOf(t.starts_at), from: kyivTimeOf(t.starts_at), to: kyivTimeOf(t.ends_at) });
/** The bookings and cuts known here begin with this week's Monday and end with next week's Sunday. */
const within = (o: Input, env: ToolEnv): { from: string; to: string } => {
  const r = range(o), today = todayOf(env), last = lastBookable(env);
  if (r.from && r.from > last) throw new Bad(`The computer is booked only until ${last}, the end of next week.`);
  if (r.to && r.to < weekStart(today)) throw new Bad(`Bookings are known from ${weekStart(today)} on.`);
  const from = r.from ?? today;
  return { from: from < weekStart(today) ? weekStart(today) : from, to: r.to && r.to < last ? r.to : last };
};
const daysOf = ({ from, to }: { from: string; to: string }): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

const bookings: Tool = (input, env) => {
  const { data, me, power } = env, r = within(fields(input), env), span = { starts_at: kyivAt(r.from, 0), ends_at: kyivAt(r.to, DAY) };
  const booked = during(data.bookings, span).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), cuts = during(power?.cuts ?? [], span);
  return answer({
    bookings: booked.map((b) => ({ id: b.id, who: nameOf(data.profiles, b.profile_id), yours: b.profile_id === me.id, ...hours(b) })),
    power_cuts: cuts.map(hours),
    power_known_for: power?.days ?? [],
    ...(power && { power_schedule_updated: `${kyivDateOf(power.updatedAt)} ${kyivTimeOf(power.updatedAt)}`, ...(power.stale && { power_schedule_may_be_old: true }) }),
  }, env, computerTable(booked, cuts, data, r));
};

const freeTime: Tool = (input, env) => {
  const o = fields(input), no = missing(o, ['from', 'to', 'minutes']);
  if (no.length) throw new Bad(`Missing: ${no.join(', ')}.`);
  if (typeof o.minutes !== 'number' || o.minutes < 30 || o.minutes > DAY) throw new Bad('minutes has to be from 30 to 1440.');
  const r = within(o, env), days = daysOf(r), after = time(o, 'after'), before = time(o, 'before');
  const start = soon(env.now), taken: Times[] = [...env.data.bookings, ...(env.power?.cuts ?? [])];
  // Without hours, one stretch from the first day to the last; with them, the same hours of each day.
  const spans: Times[] = after === undefined && before === undefined
    ? [{ starts_at: kyivAt(r.from, 0), ends_at: kyivAt(r.to, DAY) }]
    : days.map((d) => ({ starts_at: kyivAt(d, after ?? 0), ends_at: kyivAt(d, before === undefined ? DAY : before <= (after ?? 0) ? before + DAY : before) }));
  const free = spans.flatMap((s) => (s.ends_at <= start ? [] : gaps({ starts_at: s.starts_at > start ? s.starts_at : start, ends_at: s.ends_at }, taken, o.minutes as number)));
  const unknown = powerUnknown(days, env);
  return answer({
    ...cut('free', free.map((t) => {
      const ends = kyivDateOf(new Date(Date.parse(t.ends_at) - 1).toISOString());
      return { ...hours(t), minutes: minutes(t), ...(ends !== kyivDateOf(t.starts_at) && { ends }) };
    })),
    ...(unknown.length && { power_unknown_for: unknown }),
  }, env, freeTable(free, r, o.minutes));
};

const messages: Tool = (_input, env) => {
  const { data, notes = [] } = env, name = (id: string) => nameOf(data.profiles, id);
  return answer({
    messages: notes.map((n) => ({ from: name(n.from_id), to: name(n.to_id), at: `${kyivDateOf(n.created_at)} ${kyivTimeOf(n.created_at)}`, text: n.body, read: !!n.read_at })),
  }, env, notesTable(notes, data));
};

/** The tools that only look. Figures come from the same functions the pages use. */
export const READ: Record<string, Tool> = {
  get_overview: answering(overview), summarize_period: answering(summary), list_deals: answering(deals), list_expenses: answering(expenses),
  list_payouts: answering(payouts), preview_payout: answering(preview), list_bookings: answering(bookings), find_free_time: answering(freeTime), list_messages: answering(messages),
};
