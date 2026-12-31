import type { AllData, Note } from '../data/api';
import { linkTo } from '../deals/linked';
import type { PayoutDraft, PayoutPlan } from '../deals/payoutActions';
import { kyivDateOf, kyivTimeOf } from '../lib/dates';
import { dealTotals, expenseTotal, less, type PeriodSummary } from '../lib/figures';
import { dm, dmy, eur, whereN } from '../lib/format';
import { minutes } from '../lib/free';
import { KIND } from '../lib/kinds';
import { dealShare, isShared, leftEur, payoutBreakdown, sumEur, toCents } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import { inRange, rangeLabel, type Range } from '../lib/period';
import { platformName } from '../lib/platforms';
import { hm, span, weekday, type Times } from '../lib/schedule';
import type { Booking, Deal, Expense, Payout, Profile } from '../lib/types';
import { gram } from './gram';
import type { Column, Part, Table } from './types';

/** Nothing found makes no table: the words say so. */
const made = (t: Table): Table | undefined => (t.parts.length ? t : undefined);
const parts = (...all: Part[]): Part[] => all.filter((p) => p.rows.length > 0);
const about = (...what: (string | undefined)[]): string => what.filter(Boolean).join(' · ');
const col = (label: string, how: 'brief' | '' = ''): Column => ({ label, ...(how && { brief: true }) });
const num = (label: string, how: 'brief' | '' = ''): Column => ({ ...col(label, how), n: true });
const links = (list: { id: string }[]) => list.map((x) => linkTo(x.id));
const what = (x: Expense) => x.note || KIND[x.kind];

const dealPart = (list: Deal[], data: AllData, me: Profile): Part => {
  const t = dealTotals(list, data.periods, me.id);
  return {
    caption: 'Deals',
    head: [col('Date', 'brief'), col('Bot', 'brief'), col('Platform'), num('Gold'), num('Amount', 'brief'), num('Your share')],
    rows: list.map((d) => [
      dmy(kyivDateOf(d.occurred_at)), whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? 'Unknown'),
      platformName(d.platform) + (d.status === 'in_progress' ? ', in progress' : ''), gram(d.gold_qty), eur(d.amount_eur), eur(dealShare(d, data.periods, me.id)),
    ]),
    to: links(list),
    foot: ['Total', '', '', gram(t.gold), eur(t.amount), eur(t.mine)],
  };
};

const expenseStatus = (x: Expense): string => {
  if (isShared(x.kind)) return x.payout_id ? 'Returned' : 'Waiting';
  const left = leftEur(x);
  return left <= 0 ? 'Returned' : left < x.amount_eur ? `${eur(left)} left` : 'Waiting';
};

const expensePart = (list: Expense[], data: AllData): Part => ({
  caption: 'Expenses',
  head: [col('Date', 'brief'), col('What', 'brief'), col('Paid by'), num('Amount', 'brief'), col('Status')],
  rows: list.map((x) => [dmy(x.date), what(x), nameOf(data.profiles, x.paid_by), eur(x.amount_eur), expenseStatus(x)]),
  to: links(list),
  foot: ['Total', '', '', eur(expenseTotal(list)), ''],
});

const payoutPart = (list: Payout[], data: AllData): Part => {
  const people = ordered(data.profiles), split = list.map((p) => payoutBreakdown(p, data.expenses, data.periods));
  const returned = split.map((s) => s.returned.map((x) => `${nameOf(data.profiles, x.paid_by)}: ${what(x)} ${eur(x.amount_eur)}`).join(', '));
  const more: [label: string, cells: string[]][] = [['Returned', returned], ['Note', list.map((p) => p.note ?? '')]];
  const filled = more.filter(([, cells]) => cells.some(Boolean));
  return {
    caption: 'Payouts',
    head: [col('Date', 'brief'), col('Platform', 'brief'), num('Amount', 'brief'), ...people.map((p) => num(p.display_name)), ...filled.map(([label]) => col(label))],
    rows: list.map((p, i) => [dmy(p.date), platformName(p.platform), eur(p.amount_eur), ...people.map((q) => eur(split[i].total[q.id] ?? 0)), ...filled.map(([, cells]) => cells[i])]),
    to: links(list),
    foot: ['Total', '', eur(sumEur(list, (p) => p.amount_eur)), ...people.map((q) => eur(sumEur(split, (s) => s.total[q.id] ?? 0))), ...filled.map(() => '')],
  };
};

export const dealsTable = (list: Deal[], data: AllData, me: Profile, r: Range, ...asked: (string | undefined)[]): Table | undefined => {
  const t = dealTotals(list, data.periods, me.id);
  return made({
    title: 'Deals', about: about(rangeLabel(r), ...asked), parts: parts(dealPart(list, data, me)),
    figures: [{ label: 'Deals', value: String(t.count) }, { label: 'Gold', value: gram(t.gold) }, { label: 'Amount', value: eur(t.amount) }, { label: 'Your share', value: eur(t.mine) }],
  });
};

export const expensesTable = (list: Expense[], data: AllData, r: Range, ...asked: (string | undefined)[]): Table | undefined => made({
  title: 'Expenses', about: about(rangeLabel(r), ...asked), parts: parts(expensePart(list, data)),
  figures: [{ label: 'Expenses', value: String(list.length) }, { label: 'Total', value: eur(expenseTotal(list)) }],
});

export const payoutsTable = (list: Payout[], data: AllData, r: Range, ...asked: (string | undefined)[]): Table | undefined => made({
  title: 'Payouts', about: about(rangeLabel(r), ...asked), parts: parts(payoutPart(list, data)),
  figures: [{ label: 'Payouts', value: String(list.length) }, { label: 'Total', value: eur(sumEur(list, (p) => p.amount_eur)) }],
});

interface Balance {
  total: number;
  platforms: { name: string; eur: number }[];
  inProgress: number;
  partners: { name: string; pct: number; now: number; invested: number }[];
  /** Shared costs the next payout returns, and the rest that is still owed. */
  returned: Expense[];
  owed: Expense[];
}

const owedPart = (caption: string, list: Expense[], left: (x: Expense) => number, data: AllData): Part => ({
  caption, head: [col('Date', 'brief'), col('What', 'brief'), col('Paid by'), num('Amount', 'brief')],
  rows: list.map((x) => [dmy(x.date), what(x), nameOf(data.profiles, x.paid_by), eur(left(x))]),
  to: links(list), foot: ['Total', '', '', eur(sumEur(list, left))],
});

export const balanceTable = (b: Balance, data: AllData): Table => ({
  title: 'Balance',
  figures: [
    { label: 'On platforms', value: eur(b.total) }, ...b.platforms.map((p) => ({ label: p.name, value: eur(p.eur) })),
    ...(b.inProgress ? [{ label: 'In progress, not counted', value: eur(b.inProgress) }] : []),
  ],
  parts: parts(
    {
      caption: 'Partners', head: [col('Partner', 'brief'), num('Share', 'brief'), num('Share now', 'brief'), num('Invested')],
      rows: b.partners.map((p) => [p.name, `${p.pct}%`, eur(p.now), eur(p.invested)]),
    },
    owedPart('Returned by the next payout', b.returned, (x) => x.amount_eur, data),
    owedPart('Other spending to return', b.owed, leftEur, data),
  ),
});

/** What a payout would do, if there were one. */
export const previewTable = (d: PayoutDraft, p: PayoutPlan, picked: Expense[], data: AllData): Table => ({
  title: 'Payout preview', about: about(platformName(d.platform), dmy(d.date)),
  figures: [
    { label: 'Withdrawn', value: eur(d.amount) }, { label: 'Returned', value: eur(p.back) },
    { label: `Left on ${platformName(d.platform)}`, value: eur((toCents(p.there) - toCents(d.amount)) / 100) },
  ],
  parts: parts(
    {
      caption: 'Partners', head: [col('Partner', 'brief'), num('Share of profit'), num('Paid back'), num('Gets', 'brief')],
      rows: ordered(data.profiles).map((q) => [q.display_name, eur(p.split!.parts[q.id] ?? 0), eur(p.split!.back[q.id] ?? 0), eur(p.split!.total[q.id] ?? 0)]),
    },
    owedPart('Returned', [...p.auto, ...picked], (x) => x.amount_eur, data),
  ),
});

type Period = { range: Range; sum: PeriodSummary };

const signed = (n: number, text: string) => (n > 0 ? `+${text}` : text);

const LINES: [label: string, of: (s: PeriodSummary) => number, show: (n: number) => string][] = [
  ['Income', (s) => s.income, eur], ['Expenses', (s) => s.expenses, eur], ['Paid out', (s) => s.paidOut, eur], ['Deals', (s) => s.deals, String], ['Gold', (s) => s.gold, gram],
];

/** Two periods side by side, under these names. */
const beside = (one: PeriodSummary, other: PeriodSummary, names: [string, string]): Part => {
  const diff = less(one, other);
  return {
    head: [col('', 'brief'), num(names[0], 'brief'), num(names[1], 'brief'), num('Difference', 'brief')],
    rows: LINES.map(([label, of, show]) => [label, show(of(one)), show(of(other)), signed(of(diff), show(of(diff)))]),
  };
};

/** The deals, expenses and payouts a period was added up from, newest first. */
const behind = (r: Range, doneDeals: Deal[], data: AllData, me: Profile): Part[] => {
  const newest = <T extends { date: string }>(list: T[]) => list.filter((x) => inRange(x.date, r)).sort((a, b) => b.date.localeCompare(a.date));
  return parts(
    dealPart(doneDeals.filter((d) => inRange(kyivDateOf(d.occurred_at), r)).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)), data, me),
    expensePart(newest(data.expenses), data), payoutPart(newest(data.payouts), data),
  );
};

/** A period, or two side by side, and the deals, expenses and payouts they were added up from. */
export const summaryTable = (one: Period, other: Period | null, doneDeals: Deal[], data: AllData, me: Profile): Table | undefined => {
  if (!other) return made({ title: 'Summary', about: rangeLabel(one.range), figures: LINES.map(([label, of, show]) => ({ label, value: show(of(one.sum)) })), parts: behind(one.range, doneDeals, data, me) });
  const names: [string, string] = [rangeLabel(one.range), rangeLabel(other.range)];
  return {
    title: 'Summary', about: about(...names), figures: [],
    parts: [beside(one.sum, other.sum, names), ...[one, other].flatMap((p, i) => behind(p.range, doneDeals, data, me).map((x) => ({ ...x, caption: `${x.caption}, ${names[i]}` })))],
  };
};

const at = (iso: string) => `${dm(kyivDateOf(iso))} ${kyivTimeOf(iso)}`;
export const notesTable = (notes: Note[], data: AllData): Table | undefined => made({
  title: 'Messages', figures: [],
  parts: parts({
    head: [col('Sent'), col('From', 'brief'), col('To'), col('Text', 'brief'), col('Read')],
    rows: notes.map((n) => [at(n.created_at), nameOf(data.profiles, n.from_id), nameOf(data.profiles, n.to_id), n.body, n.read_at ? 'Yes' : 'No']),
  }),
});

interface Week {
  one: Period;
  before: Period;
  mine: number;
  shareNow: number;
  /** What each bot and each platform brought: its name, deals and euros. */
  sources: { name: string; deals: number; eur: number }[];
  waiting: Expense[];
}

/** The week that ended, as the assistant tells of it on Monday. */
export const weekTable = (w: Week, doneDeals: Deal[], data: AllData, me: Profile): Table => ({
  title: 'Last week', about: rangeLabel(w.one.range),
  figures: [{ label: 'Income', value: eur(w.one.sum.income) }, { label: 'Your part', value: eur(w.mine) }, { label: 'Your share now', value: eur(w.shareNow) }],
  parts: [
    beside(w.one.sum, w.before.sum, ['Last week', 'Week before']),
    ...parts(
      { caption: 'Where it came from', head: [col('Bot or platform', 'brief'), num('Deals'), num('Amount', 'brief')], rows: w.sources.map((s) => [s.name, String(s.deals), eur(s.eur)]) },
      owedPart('Waits to be returned', w.waiting, (x) => (isShared(x.kind) ? x.amount_eur : leftEur(x)), data),
    ),
    ...behind(w.one.range, doneDeals, data, me),
  ],
});

const dayName = (iso: string) => `${weekday(kyivDateOf(iso))} ${dm(kyivDateOf(iso))}`;
const length = (list: Times[]) => list.reduce((s, t) => s + minutes(t), 0);

export const computerTable = (booked: Booking[], cuts: Times[], data: AllData, r: Range): Table | undefined => {
  const rows = [...booked.map((b) => ({ t: b as Times, who: nameOf(data.profiles, b.profile_id) })), ...cuts.map((t) => ({ t, who: 'Power cut' }))]
    .sort((a, b) => Date.parse(a.t.starts_at) - Date.parse(b.t.starts_at));
  return made({
    title: 'Computer', about: rangeLabel(r),
    figures: [{ label: 'Bookings', value: String(booked.length) }, { label: 'Booked', value: hm(length(booked)) || '0 h' }, { label: 'Power cuts', value: String(cuts.length) }],
    parts: parts({ head: [col('Day', 'brief'), col('Time', 'brief'), col('Who', 'brief'), num('Length')], rows: rows.map(({ t, who }) => [dayName(t.starts_at), span(t), who, hm(minutes(t))]) }),
  });
};

export const freeTable = (free: Times[], r: Range, atLeast: number): Table | undefined => made({
  title: 'Free time', about: about(rangeLabel(r), `from ${hm(atLeast)}`), figures: [],
  parts: parts({
    head: [col('Day', 'brief'), col('Time', 'brief'), num('Length', 'brief')],
    rows: free.map((t) => {
      // Midnight still belongs to the day it ends.
      const last = new Date(Date.parse(t.ends_at) - 1).toISOString(), over = kyivDateOf(last) !== kyivDateOf(t.starts_at);
      return [dayName(t.starts_at), `${kyivTimeOf(t.starts_at)}–${kyivTimeOf(t.ends_at)}${over ? `, ${dayName(last)}` : ''}`, hm(minutes(t))];
    }),
  }),
});
