import type Anthropic from '@anthropic-ai/sdk';

type Tool = Anthropic.Beta.BetaTool;
type Props = Record<string, { type: string; description?: string; enum?: string[]; items?: object }>;

const tool = (name: string, description: string, properties: Props = {}, required: string[] = []): Tool => ({
  name, description, input_schema: { type: 'object', properties, required, additionalProperties: false },
});

const day = (description: string) => ({ type: 'string', description: `${description}, YYYY-MM-DD, Kyiv` });
const time = (description: string) => ({ type: 'string', description: `${description}, HH:MM, Kyiv, on the hour or half hour` });
const bot = { type: 'string', description: 'The bot as the site names it, e.g. EU-PVP-Alliance. get_overview lists them.' };
const platform = { type: 'string', enum: ['g2g', 'eldorado'] };
const from = day('First day, inclusive'), to = day('Last day, inclusive');
/** To pick out some of what matches; totals are then of those alone. */
const pick = {
  sort: { type: 'string', enum: ['newest', 'oldest', 'largest', 'smallest'], description: 'newest when left out' },
  limit: { type: 'integer', description: 'Only the first so many in that order: 3 with newest are the last three' },
  ids: { type: 'array', items: { type: 'string' }, description: 'Only these, by the ids of an earlier answer: for the total of any chosen ones' },
};
const returns = {
  type: 'array', description: 'Other spending this payout returns: the ids from list_expenses or get_overview; without amount_eur all that is left of it; [] for none',
  items: { type: 'object', properties: { id: { type: 'string' }, amount_eur: { type: 'number' } }, required: ['id'], additionalProperties: false },
};
const op = { type: 'string', enum: ['add', 'edit', 'delete'] };
const replaces = {
  type: 'string',
  description: 'The id of the unsaved card this one corrects, e.g. c3. Always set it when the person corrects a card in words: the old card loses its buttons.',
};

/** What Claude can do. Each has its code in src/assistant (read.ts, propose.ts); a test keeps the two lists equal.
 *  The propose_ tools only draw a card: nothing is saved until a person presses its button. */
export const TOOLS: Tool[] = [
  tool('get_overview', "Who is asking, the active bots, the partners and their shares, the money on each platform now, each partner's part of it, what each has invested, and the expenses waiting to be returned. Use it for any question about balances and shares."),
  tool('summarize_period', 'What a period came to: income from finished deals, expenses, payouts, deals and gold. With compare_from and compare_to also another period and the difference, first minus second. Use it for "how much did we earn, spend" and for comparing months. Leave out dates for no limit.',
    { from, to, compare_from: day('First day of the period to compare with'), compare_to: day('Its last day') }),
  tool('list_deals', 'Deals with their ids, and totals of exactly those listed: how many, gold, euros, the part of the person asking, the average deal and price of a gram, and euros by bot and by platform. For the last three, the largest, or any chosen ones use limit, sort and ids: their totals come ready. Leave out the dates for all time.',
    { bot, platform, from, to, ...pick }),
  tool('list_expenses', 'Expenses with their ids, who paid, whether each is returned, and the total of exactly those listed. limit, sort and ids pick some out.',
    { from, to, kind: { type: 'string', enum: ['sub', 'services', 'other'] }, paid_by: { type: 'string', enum: ['vlad', 'max', 'bogdan'] }, ...pick }),
  tool('list_payouts', 'Payouts with their ids, what each returned and who got what, and the total of exactly those listed. limit, sort and ids pick some out.', { from, to, platform, ...pick }),
  tool('preview_payout', 'What a payout would give each partner, without making one: who gets what, which subscriptions and services it returns by itself, which Other spending waits, and what is left on the platform. For anyone, and for "if we withdraw…" questions.',
    { platform, amount_eur: { type: 'number' }, date: day('The day of the payout; today when left out'), returns }, ['platform', 'amount_eur']),
  tool('list_messages', 'The last messages between the person asking and the other partners, newest first, and whether each was read.'),
  tool('list_bookings', "Who has the shared computer when, with ids, and the power cuts known so far. Knows this week and the next. Without dates: from today on.", { from, to }),
  tool('find_free_time', "Stretches when the shared computer is free and has power, soonest first. Use it when the person names no exact hours, or when theirs are taken.",
    { from, to, minutes: { type: 'integer', description: 'How long it has to be, at least 30' }, after: time('Not earlier in the day than'), before: time('Ends not later than; 00:00 is midnight') },
    ['from', 'to', 'minutes']),
  tool('propose_deal', 'Shows a card for one deal: a new one, a change of one, or a deletion. For a new deal give bot, platform, gold and amount_eur; if the person or the screenshot leaves one out, ask instead of calling. For edit give id and only what changes; for delete only id.',
    {
      op, id: { type: 'string', description: 'For edit and delete: the deal from list_deals' }, bot, platform, date: day('The day of the deal; today when nobody says'),
      gold: { type: 'number', description: 'Gold in the deal, g' }, amount_eur: { type: 'number', description: 'The sum exactly as the person or the screenshot gives it, whatever sign stands by it: never computed or converted. When a page shows both a price and what is received after commission, the latter.' }, replaces,
    }, ['op']),
  tool('propose_expense', "Shows a card for one expense: a new one, a change, or a deletion. For a new one give what, amount_eur and kind; ask for what is missing. Paid by the person asking and today, unless they say otherwise. One that a payout has returned can't be changed.",
    {
      op, id: { type: 'string', description: 'For edit and delete: the expense from list_expenses' }, what: { type: 'string', description: 'What the money was for, short, in the words of the person' },
      amount_eur: { type: 'number', description: 'The sum exactly as given' }, date: day('The day it was paid; today when nobody says'),
      kind: { type: 'string', enum: ['sub', 'services', 'other'], description: 'sub: a subscription, such as WoW or a VPN. services: a paid service, such as a server or proxies. other: anything else, such as hardware. Ask when it is not clear.' },
      paid_by: { type: 'string', enum: ['vlad', 'max', 'bogdan'], description: 'Who paid from their own pocket' }, replaces,
    }, ['op']),
  tool('propose_payout', 'Only for Vlad: shows a card for money he withdrew from one platform, a change of a payout, or a deletion. For a new one give platform and amount_eur. Subscriptions and services go back by themselves. When Other spending waits, first ask him which to return and how much, and give the answer in returns.',
    {
      op, id: { type: 'string', description: 'For edit and delete: the payout from list_payouts' }, platform, amount_eur: { type: 'number', description: 'What was withdrawn, exactly as given' },
      date: day('The day of the payout; today when nobody says'), note: { type: 'string' }, returns, replaces,
    }, ['op']),
  tool('propose_bot', 'Shows a card for a new bot, or for archiving one: its deals stay, and it leaves the forms. Bots are not renamed or deleted.',
    {
      op: { type: 'string', enum: ['add', 'archive'] }, name: { type: 'string', description: 'For add: Faction-Type-Region, e.g. Horde-PvP-Europe. Ask for whatever of the three is missing.' },
      vm: { type: 'string', description: 'For add, if the person names it: the Hyper-V machine, e.g. Project_12345678' }, bot, replaces,
    }, ['op']),
  tool('propose_shares', "Only for Vlad: shows a card for new shares of all three partners, in percent, exactly 100 together. They apply from today; earlier profit stays split by the old ones. If he names only one or two, ask for the rest.",
    { vlad: { type: 'number' }, max: { type: 'number' }, bogdan: { type: 'number' }, replaces }, ['vlad', 'max', 'bogdan']),
  tool('propose_profile', "Shows a card for the display name or the initial of the person asking, never of another partner. Give only what changes.",
    { name: { type: 'string' }, initial: { type: 'string', description: 'One or two letters, shown in the round badge' }, replaces }),
  tool('propose_message', 'Shows a card with a message from the person asking to another partner, or to both. It is sent when they press Send, and joins the chat of the one it is for.',
    {
      to: { type: 'array', items: { type: 'string', enum: ['vlad', 'max', 'bogdan'] }, description: 'Who it is for, never the person asking' },
      text: { type: 'string', description: 'The message as they would write it themselves, in the first person' }, replaces,
    }, ['to', 'text']),
  tool('propose_booking', "Shows a card for the shared computer: new hours on one day or several of one week, a move of the person's own booking, or its deletion. For edit give id and all of dates (one), from and to.",
    {
      op, id: { type: 'string', description: 'For edit and delete: the booking from list_bookings' }, dates: { type: 'array', items: { type: 'string' }, description: 'Days, YYYY-MM-DD, all in one week' },
      from: time('Start'), to: time('End; at or before the start means the next day'), replaces,
    }, ['op']),
];
