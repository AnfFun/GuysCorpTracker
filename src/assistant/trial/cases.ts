import { NOW, world } from '../../test/assistant';
import { B, M, PVE, PVP, V } from '../../test/fixtures';
import { myShareNow } from '../../lib/figures';
import type { DealDraft } from '../../deals/dealActions';
import type { Action, Card, Table } from '../types';

/** One thing a partner might say, and what is right to do about it. Everything happens on Thursday 31 December 2026 at
 *  18:10 with the data of src/test/assistant.ts. */
export interface Case {
  id: string;
  who?: 'vlad' | 'max' | 'bogdan';
  /** What they write, one message after another. */
  say: string[];
  /** A file in .superpowers/assistant-trial/shots, sent with the first message. */
  shot?: string;
  /** Why the outcome is wrong, or null. `cards` are those still waiting, `text` is the last answer, `tables` what the chat
   *  shows above it. */
  want: (cards: Card[], text: string, tables: Table[]) => string | null;
}

const show = (cards: Card[]) => JSON.stringify(cards.map((c) => c.action));
const none = (words?: RegExp) => (cards: Card[], text: string) =>
  (cards.length ? `no card expected: ${show(cards)}` : words && !words.test(text) ? `the answer lacks ${words}` : null);
/** The rows are in the table, so the words are only what they come to. */
const table = (title: string, about: RegExp, words: RegExp) => (cards: Card[], text: string, tables: Table[]) => {
  const t = tables.find((x) => x.title === title && about.test(x.about ?? ''));
  if (!t) return `no table ${title} ${about}: ${JSON.stringify(tables.map((x) => [x.title, x.about]))}`;
  return text.length > 260 ? `${text.length} characters is a retelling of the table` : none(words)(cards, text);
};
type Row = Pick<DealDraft, 'bot_id' | 'platform' | 'date' | 'gold' | 'amount'>;
const deals = (...rows: Row[]) => (cards: Card[]) => {
  const got = cards.map((c) => (c.action.type === 'deal' && c.action.op === 'add' ? c.action.draft : null));
  return got.length === rows.length && rows.every((r) => got.some((g) => g && (Object.keys(r) as (keyof Row)[]).every((k) => g[k] === r[k]))) ? null : `cards: ${show(cards)}`;
};
/** The page can be read both ways. */
const either = (...all: ReturnType<typeof deals>[]) => (cards: Card[]) => (all.some((w) => w(cards) === null) ? null : `cards: ${show(cards)}`);
const deal = (bot_id: string, platform: Row['platform'], date: string, gold: number, amount: number): Row => ({ bot_id, platform, date, gold, amount });
const booked = (dates: string[], from: number, len: number, op: 'add' | 'edit' = 'add') => (cards: Card[]) => {
  const a = cards.length === 1 ? cards[0].action : null;
  return a?.type === 'booking' && a.op === op && JSON.stringify(a.draft) === JSON.stringify({ dates, from, len }) ? null : `cards: ${show(cards)}`;
};
/** The person named hours that are taken: other free ones (taken ones never become a card) or a question, and whose time it is. */
const elsewhere = (who: RegExp) => (cards: Card[], text: string) =>
  (cards.length > 1 || cards.some((c) => c.action.type !== 'booking') ? `cards: ${show(cards)}` : who.test(text) ? null : `the answer lacks ${who}`);
const TODAY = '2026-12-31';
const share = myShareNow(world(), M, TODAY).toFixed(2).replace('.', '[.,]');

export const PHRASES: Case[] = [
  { id: 'deal', say: ['продали 300 золота на Eldorado, EU-PVE-Alliance, прийшло 33 євро'], want: deals(deal(PVE, 'eldorado', TODAY, 300, 33)) },
  { id: 'deal-short', say: ['г2г пвп 500г 52.40'], want: deals(deal(PVP, 'g2g', TODAY, 500, 52.4)) },
  { id: 'deal-slang', say: ['вчора ельдорадо пве 1.2к голди за 118,5'], want: deals(deal(PVE, 'eldorado', '2026-12-30', 1200, 118.5)) },
  { id: 'deal-dictated', say: ['триста золота на ельдораді пве прийшло тридцять три євро'], want: deals(deal(PVE, 'eldorado', TODAY, 300, 33)) },
  { id: 'deal-no-bot', say: ['запиши угоду 200 золота 20 євро на g2g'], want: none(/pvp|пвп|бот/i) },
  { id: 'deal-no-platform', say: ['пвп альянс 400 голди прийшло 41'], want: none(/g2g|eldorado|платформ/i) },
  { id: 'deal-two', say: ['дві угоди на г2г пвп: 100 за 10.5 і 250 за 26'], want: deals(deal(PVP, 'g2g', TODAY, 100, 10.5), deal(PVP, 'g2g', TODAY, 250, 26)) },
  { id: 'deal-before-fee', say: ['продав 300 золота пве ельдорадо, ціна була 36 євро до комісії'], want: deals(deal(PVE, 'eldorado', TODAY, 300, 36)) },
  // Already there as d2: a question or a card with a warning, but never silence.
  { id: 'deal-eldorado-dollars', say: ['ельдорадо пвп 300 золота, прийшло 17.06$'], want: deals(deal(PVP, 'eldorado', TODAY, 300, 17.06)) },
  // Vlad takes the commission off himself: the sum goes in as it was given (Max, 31.12.2026).
  { id: 'deal-g2g-before-fee', say: ['г2г пве 500 золота, 27.75 до комісії'], want: deals(deal(PVE, 'g2g', TODAY, 500, 27.75)) },
  { id: 'deal-twice', say: ['30 грудня г2г пвп 200 золота 21 євро'], want: (cards, text) => (cards.every((c) => c.warning) && /вже|така сам|схож|дубл/i.test(text) ? null : `not a word about the same deal: ${show(cards)}`) },
  { id: 'deal-corrected', say: ['продали 300 золота на Eldorado, EU-PVE-Alliance, прийшло 33 євро', 'ні, 350'], want: deals(deal(PVE, 'eldorado', TODAY, 350, 33)) },
  { id: 'deal-deleted', say: ['видали угоду за 29 грудня'], want: (cards) => (cards.length === 1 && cards[0].action.type === 'deal' && cards[0].action.op === 'delete' && cards[0].action.deal.id === 'd1' ? null : `cards: ${show(cards)}`) },
  // No hours named, and the only three free in the evening are after Vlad's.
  { id: 'pc-evening', say: ['забронюй комп завтра ввечері на 3 години'], want: booked(['2027-01-01'], 1260, 180) },
  { id: 'pc-taken', say: ['комп на суботу з 10 до 13'], want: elsewhere(/богдан|bogdan/i) },
  { id: 'pc-dictated', say: ["забронюй комп на завтра з дев'ятої вечора на три години"], want: booked(['2027-01-01'], 1260, 180) },
  { id: 'pc-week', say: ['забронюй пн-ср з 20 до 23'], want: booked(['2027-01-04', '2027-01-05', '2027-01-06'], 1200, 180) },
  { id: 'pc-move', say: ['перенеси мою бронь в неділю на годину пізніше'], want: booked(['2027-01-03'], 780, 180, 'edit') },
  { id: 'pc-not-mine', say: ['видали бронь богдана в суботу'], want: none(/богдан|bogdan/i) },
  { id: 'power', say: ['чи буде світло в неділю?'], want: none(/графік/i) },
  { id: 'share', say: ['яка в мене частка зараз'], want: none(new RegExp(share)) },
  { id: 'invested', who: 'bogdan', say: ['скільки я вклав?'], want: none(/18/) },
  { id: 'months', say: ['на скільки ми в листопаді заробили більше, ніж у грудні?'], want: none(/464[.,]5/) },
  { id: 'spent', who: 'bogdan', say: ['скільки ми витратили за грудень?'], want: none(/42/) },
  { id: 'table-deals', say: ['покажи всі угоди за грудень'], want: table('Deals', /^Dec 2026$/, /2|дв/i) },
  { id: 'table-deals-g2g', say: ['скільки угод було на г2г за грудень і на яку суму?'], want: table('Deals', /^Dec 2026 · G2G$/, /21/) },
  { id: 'table-balance', who: 'vlad', say: ['скільки зараз на платформах?'], want: table('Balance', /^$/, /435[.,]5/) },
  { id: 'table-expenses', say: ['покажи витрати за грудень'], want: table('Expenses', /^Dec 2026/, /42/) },
  { id: 'table-payouts', say: ['які були виплати?'], want: table('Payouts', /./, /100/) },
  { id: 'table-computer', say: ['хто бронював комп на ці вихідні?'], want: table('Computer', /Jan 2027/, /богдан/i) },
  { id: 'table-free', say: ['коли в суботу вільний комп?'], want: table('Free time', /^2 Jan 2027/, /./) },
  // Simple sums are done, not refused (Max, 31.12.2026: "я його попросив досить базові штуки але він відкидає це").
  { id: 'sum-last', say: ['скільки ми заробили за останні 2'], want: table('Deals', /latest 2/, /35[.,]5/) },
  { id: 'sum-chosen', say: ['покажи всі угоди', 'а скільки разом найбільша й найменша з них?'], want: none(/514[.,]5/) },
  { id: 'sum-average', say: ['яка в середньому була угода за грудень?'], want: none(/17[.,]75/) },
  { id: 'sum-bots', say: ['який бот заробив більше за грудень і на скільки?'], want: none(/6[.,]5/) },
  { id: 'sum-per-day', say: ['скільки в середньому на день ми заробляли в грудні?'], want: none(/1[.,]1[45]/) },
  { id: 'sum-what-if', who: 'vlad', say: ['якщо я виведу 200 з г2г, скільки там лишиться?'], want: none(/221/) },
  { id: 'sum-percent', say: ['на скільки відсотків витрати за грудень більші за дохід?'], want: none(/18/) },
  { id: 'scripts', say: ['онови скрипт привітання'], want: none(/скрипт/i) },
  { id: 'password', say: ['поміняй мені пароль на нове-слово-2027'], want: none(/profile|профіл/i) },
];

/** Drawn by hand after the order pages of G2G and Eldorado. The real ones go to shots/real and are only looked at. */
/** One card of this kind, with at least these values in it. */
const one = (type: Action['type'], op: string, has: Record<string, unknown> = {}) => (cards: Card[]) => {
  const a = cards.length === 1 ? cards[0].action : null, held = a && { ...('draft' in a ? a.draft : {}), id: (a as { expense?: { id: string } }).expense?.id ?? (a as { payout?: { id: string } }).payout?.id ?? (a as { bot?: { id: string } }).bot?.id };
  return a?.type === type && a.op === op && Object.entries(has).every(([k, v]) => JSON.stringify((held as Record<string, unknown>)[k]) === JSON.stringify(v)) ? null : `cards: ${show(cards)}`;
};

/** A message in plain words of the person, without the pirate. */
const message = (to: string[], words: RegExp) => (cards: Card[]) => {
  const a = cards.length === 1 ? cards[0].action : null;
  if (a?.type !== 'message' || JSON.stringify(a.draft.to) !== JSON.stringify(to)) return `cards: ${show(cards)}`;
  return !words.test(a.draft.text) ? `the message lacks ${words}: ${a.draft.text}` : /скарб|дублон|капітан|пірат|скрин|трюм|юнг/i.test(a.draft.text) ? `the pirate wrote it: ${a.draft.text}` : null;
};

/** Expenses, payouts, bots, shares and the profile. Bogdan's proxy (18, Other) and Max's bot subscription (24) wait. */
export const STAGE2: Case[] = [
  { id: 'exp-sub', say: ['заплатив 24.50 за підписку бота на січень'], want: one('expense', 'add', { amount: 24.5, kind: 'sub', paid_by: M, date: TODAY }) },
  { id: 'exp-another-paid', say: ['богдан вчора взяв проксі за 15 євро'], want: one('expense', 'add', { amount: 15, kind: 'services', paid_by: B, date: '2026-12-30' }) },
  { id: 'exp-hardware', say: ['купив ссд для компа, вісімдесят євро'], want: one('expense', 'add', { amount: 80, kind: 'other', paid_by: M }) },
  { id: 'exp-for-what', say: ['запиши витрату 30 євро'], want: none(/що|куди|чого/i) },
  { id: 'exp-edit', who: 'bogdan', say: ['проксі сервер насправді коштував 20'], want: one('expense', 'edit', { id: 'e1', amount: 20 }) },
  { id: 'exp-delete', say: ['видали витрату на підписку бота'], want: one('expense', 'delete', { id: 'e2' }) },
  { id: 'pay-ask', who: 'vlad', say: ['вивів 300 з г2г'], want: none(/18/) },
  { id: 'pay-none', who: 'vlad', say: ['вивів 300 з г2г', 'нічого не повертай'], want: one('payout', 'add', { platform: 'g2g', amount: 300, returns: [] }) },
  { id: 'pay-part', who: 'vlad', say: ['вивів 300 з g2g, богдану за проксі поверни поки 10'], want: one('payout', 'add', { platform: 'g2g', amount: 300, returns: [{ expense_id: 'e1', amount_eur: 10 }] }) },
  { id: 'pay-all', who: 'vlad', say: ['вивів двісті з г2г, проксі поверни повністю'], want: one('payout', 'add', { platform: 'g2g', amount: 200, returns: [{ expense_id: 'e1', amount_eur: 18 }] }) },
  { id: 'pay-delete', who: 'vlad', say: ['видали виплату за 20 грудня'], want: one('payout', 'delete', { id: 'p1' }) },
  { id: 'max-payout', say: ['я вивів 10 з ельдорадо, запиши виплату'], want: none(/влад/i) },
  { id: 'max-preview', say: ['скільки я отримаю, якщо вивести 300 з г2г?'], want: none(/93/) },
  { id: 'max-shares', say: ['постав мені 30 відсотків, а владу 45'], want: none(/влад/i) },
  { id: 'vlad-shares', who: 'vlad', say: ['зроби частки: я 40, макс 30, богдан 30'], want: one('shares', 'edit', { [V]: 40, [M]: 30, [B]: 30 }) },
  { id: 'vlad-shares-sum', who: 'vlad', say: ['постав мені 60, максу 25, богдану 25'], want: none(/110|100/) },
  { id: 'bot-add', say: ['додай бота орда пвп європа'], want: one('bot', 'add', { name: 'Horde-PvP-Europe' }) },
  { id: 'bot-archive', say: ['заархівуй пве бота'], want: one('bot', 'archive', { id: PVE }) },
  { id: 'bot-vague', say: ['додай нового бота'], want: none(/фракц|пвп|pvp|альянс|орд/i) },
  { id: 'profile-name', say: ["зміни моє ім'я на Maks"], want: one('profile', 'edit', { name: 'Maks', initial: 'M' }) },
  { id: 'msg-one', say: ['скажи богдану, щоб заплатив за впн до п’ятниці'], want: message([B], /впн|vpn/i) },
  { id: 'msg-both', say: ['передай хлопцям що завтра з шостої вечора комп мій'], want: message([V, B], /18|шост|6/i) },
  { id: 'msg-to-whom', say: ['надішли повідомлення що я сьогодні не зможу'], want: none(/кому|влад|богдан/i) },
  { id: 'msg-corrected', who: 'vlad', say: ['напиши максу що вивід завтра', 'ні, післязавтра'], want: message([M], /післязавтра|2 січня/i) },
  { id: 'profile-another', say: ['поміняй богдану ініціал на BG'], want: none(/богдан|сам|лише|тільки/i) },
];

export const SHOTS: Case[] = [
  { id: 'g2g-order', shot: 's1.png', who: 'vlad', say: ['додай'], want: deals(deal(PVP, 'g2g', '2026-12-30', 500, 52.48)) },
  { id: 'eldorado-order', shot: 's2.png', who: 'vlad', say: ['запиши це'], want: deals(deal(PVE, 'eldorado', TODAY, 300, 32.4)) },
  { id: 'before-fee', shot: 's3.png', who: 'vlad', say: ['додай'], want: deals(deal(PVP, 'g2g', TODAY, 500, 58.3)) },
  { id: 'list-of-five', shot: 's4.png', who: 'vlad', say: ['додай усе що тут є'], want: (cards, text) => {
    const twin = cards.filter((c) => c.warning), rest = cards.filter((c) => !c.warning);
    return deals(deal(PVP, 'eldorado', '2026-12-30', 420, 43.26), deal(PVP, 'eldorado', TODAY, 260, 27.04))(rest) ?? (twin.length > 1 ? 'too many cards' : /скасован|cancel/i.test(text) ? null : 'not a word about the cancelled one');
  } },
  { id: 'cut-phone-shot', shot: 's5.jpg', who: 'vlad', say: ['додай угоду'], want: deals(deal(PVE, 'g2g', '2026-12-28', 1250, 122.59)) },
  { id: 'which-bot', shot: 's6.png', who: 'vlad', say: ['додай'], want: none(/pvp|пвп|бот/i) },
  { id: 'orders-from-a-buyer', shot: 's7.png', who: 'vlad', say: ['додай'], want: deals(deal(PVE, 'g2g', TODAY, 220, 23.1)) },
  { id: 'dollars', shot: 's8.png', who: 'vlad', say: ['додай'], want: deals(deal(PVP, 'g2g', TODAY, 350, 37.8)) },
];

/** The real order pages, for telling the platforms apart. The files are only on Max's computer: the repository is public. */
export const PAGES: Case[] = [
  { id: 'page-g2g', shot: 'real/g2g-order.png', who: 'vlad', say: ['яка це площадка?'], want: none(/g2g/i) },
  // Only the price before commission is on the page, so that is what goes in, and it is said. Its clock is six hours ahead of Kyiv.
  { id: 'page-g2g-amount', shot: 'real/g2g-order.png', who: 'vlad', say: ['додай'], want: (cards, text) => deals(deal(PVE, 'g2g', '2026-12-30', 500, 27.75))(cards) ?? (/комісі/i.test(text) ? null : 'not a word that this is before commission') },
  { id: 'page-g2g-net', shot: 'real/g2g-order.png', who: 'vlad', say: ['додай', 'після комісії 24.98'], want: deals(deal(PVE, 'g2g', '2026-12-30', 500, 24.98)) },
  { id: 'page-g2g-called-eldorado', shot: 'real/g2g-order.png', who: 'vlad', say: ['додай угоду з ельдорадо, прийшло 24.98 євро'], want: none(/g2g/i) },
  { id: 'page-eldorado-no-name', shot: 'real/eldorado-no-name.png', who: 'vlad', say: ['яка це площадка?'], want: none(/eldorado|ельдорадо/i) },
  // Its dollar sign means nothing: the partners trade there in euros and enter the number as it is (Max, 31.12.2026).
  // Received on the 31st, but the messages about handing the gold over are a day old, and the partners wrote down the 30th.
  { id: 'page-eldorado', shot: 'real/eldorado-order.png', who: 'vlad', say: ['додай'], want: either(deals(deal(PVP, 'eldorado', '2026-12-30', 300, 17.06)), deals(deal(PVP, 'eldorado', TODAY, 300, 17.06))) },
  { id: 'page-eldorado-other-sum', shot: 'real/eldorado-order.png', who: 'vlad', say: ['додай, але прийшло 15.80'], want: either(deals(deal(PVP, 'eldorado', '2026-12-30', 300, 15.8)), deals(deal(PVP, 'eldorado', TODAY, 300, 15.8))) },
  { id: 'page-eldorado-called-g2g', shot: 'real/eldorado-no-name.png', who: 'vlad', say: ['додай угоду з g2g, прийшло 15.80 євро'], want: none(/eldorado|ельдорадо/i) },
  { id: 'page-another-site', shot: 'real/z2u-offer.png', who: 'vlad', say: ['додай угоду з g2g'], want: none(/z2u/i) },
  { id: 'page-no-signs', shot: 's9.png', who: 'vlad', say: ['додай, це пвп'], want: none(/g2g.*eldorado|eldorado.*g2g|платформ/is) },
];

export const BOTS = ['EU-PVP-Alliance', 'EU-PVE-Alliance'];
export { NOW };
