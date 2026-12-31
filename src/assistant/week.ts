import type { AllData } from '../data/api';
import { addDays, kyivDateOf } from '../lib/dates';
import { less, myShareNow, periodSummary } from '../lib/figures';
import { whereN } from '../lib/format';
import { dealShare, doneDeals, isShared, leftEur, sumEur, waitingShared } from '../lib/money';
import { nameOf } from '../lib/people';
import { inRange } from '../lib/period';
import { platformName } from '../lib/platforms';
import type { Deal, Profile } from '../lib/types';
import { whatOf } from '../deals/payoutActions';
import { inWords, sums } from './read';
import { lastWeek } from './seen';
import { weekTable } from './tables';
import type { Table } from './types';

/** The week that ended, for the person as a table and for Claude as figures, both worked out here. */
export const weekSummary = (data: AllData, me: Profile, today: string): { table: Table; facts: object } => {
  const week = lastWeek(today), earlier = { from: addDays(week.from, -7), to: addDays(week.to, -7) }, done = doneDeals(data.deals);
  const one = periodSummary(data, week), before = periodSummary(data, earlier);
  const deals = done.filter((d) => inRange(kyivDateOf(d.occurred_at), week));
  const bot = (d: Deal) => whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? 'Unknown'), platform = (d: Deal) => platformName(d.platform), amount = (d: Deal) => d.amount_eur;
  const by = (of: (d: Deal) => string) => Object.entries(sums(deals, of, amount)).sort((a, b) => b[1] - a[1]);
  const sources = [bot, platform].flatMap((of) => by(of).map(([name, eur]) => ({ name, eur, deals: deals.filter((d) => of(d) === name).length })));
  const mine = sumEur(deals, (d) => dealShare(d, data.periods, me.id)), shareNow = myShareNow(data, me.id, today);
  const waiting = [...waitingShared(data.expenses, today), ...data.expenses.filter((x) => !isShared(x.kind) && leftEur(x) > 0).sort((a, b) => a.date.localeCompare(b.date))];
  return {
    table: weekTable({ one: { range: week, sum: one }, before: { range: earlier, sum: before }, mine, shareNow, sources, waiting }, done, data, me),
    facts: {
      last_week: { ...week, ...inWords(one) }, week_before: { ...earlier, ...inWords(before) }, difference: inWords(less(one, before)),
      by_bot_eur: Object.fromEntries(by(bot)), by_platform_eur: Object.fromEntries(by(platform)), your_part_eur: mine, your_share_now_eur: shareNow,
      waits_to_be_returned: waiting.map((x) => ({ what: whatOf(x), paid_by: nameOf(data.profiles, x.paid_by), left_eur: isShared(x.kind) ? x.amount_eur : leftEur(x), comes_back: isShared(x.kind) ? 'by itself with the next payout' : 'when Vlad picks it' })),
    },
  };
};

/** What Claude is told: nobody asked, it speaks first. */
export const weekMessage = (facts: object): string => `Це повідомлення надіслав сайт, а не людина: підсумок минулого тижня, який ти розповідаєш раз на тиждень. Людина вже бачить таблицю з цими числами. Почни словами, що це підсумок тижня, і напиши 2–3 речення: скільки заробили і чи це більше, ніж тижнем раніше, що вирізнялося, і що чекає повернення, якщо чекає. Потім одна шпилька. Інструменти не потрібні, усі числа тут:
${JSON.stringify(facts)}`;
