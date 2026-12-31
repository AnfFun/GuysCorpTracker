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
const op = { type: 'string', enum: ['add', 'edit', 'delete'] };
const replaces = {
  type: 'string',
  description: 'The id of the unsaved card this one corrects, e.g. c3. Always set it when the person corrects a card in words: the old card loses its buttons.',
};

/** What Claude can do. Each has its code in src/assistant (read.ts, propose.ts); a test keeps the two lists equal.
 *  The propose_ tools only draw a card: nothing is saved until a person presses its button. */
export const TOOLS: Tool[] = [
  tool('get_overview', "Who is asking, the active bots, the partners and their shares, the money on each platform now, each partner's part of it, what each has invested, and the expenses waiting to be returned. Use it for any question about balances and shares."),
  tool('summarize_period', 'What a period came to: income from finished deals, expenses, payouts, deals and gold. With compare_from and compare_to also another period and the difference, first minus second. Use it for "how much did we earn, spend" and for comparing months; never subtract yourself. Leave out dates for no limit.',
    { from, to, compare_from: day('First day of the period to compare with'), compare_to: day('Its last day') }),
  tool('list_deals', 'Deals, newest first, with their ids, and totals over all that match: how many, gold, euros, the part of the person asking, the average price of a gram. For a total or an average use these totals, never add up rows. Leave out the dates for all time.',
    { bot, platform, from, to }),
  tool('list_expenses', 'Expenses, newest first, with their ids, who paid, whether each is returned, and the total of all that match.',
    { from, to, kind: { type: 'string', enum: ['sub', 'services', 'other'] }, paid_by: { type: 'string', enum: ['vlad', 'max', 'bogdan'] } }),
  tool('list_payouts', 'Payouts, newest first, with their ids, what each returned and who got what, and the total of all that match.', { from, to, platform }),
  tool('list_bookings', "Who has the shared computer when, with ids, and the power cuts known so far. Knows this week and the next. Without dates: from today on.", { from, to }),
  tool('find_free_time', "Stretches when the shared computer is free and has power, soonest first. Use it when the person names no exact hours, or when theirs are taken.",
    { from, to, minutes: { type: 'integer', description: 'How long it has to be, at least 30' }, after: time('Not earlier in the day than'), before: time('Ends not later than; 00:00 is midnight') },
    ['from', 'to', 'minutes']),
  tool('propose_deal', 'Shows a card for one deal: a new one, a change of one, or a deletion. For a new deal give bot, platform, gold and exactly one amount: amount_eur, price_before_commission_eur or amount_usd. If the person or the screenshot leaves one out, ask instead of calling. For edit give id and only what changes; for delete only id.',
    {
      op, id: { type: 'string', description: 'For edit and delete: the deal from list_deals' }, bot, platform, date: day('The day of the deal; today when nobody says'),
      gold: { type: 'number', description: 'Gold in the deal, g' }, amount_eur: { type: 'number', description: 'What reached the platform AFTER its commission, in euros. Never a price before commission, never computed.' },
      price_before_commission_eur: { type: 'number', description: "G2G only: the price before G2G's commission, in euros, as beside the goods on its order page. The site takes the commission off." },
      amount_usd: { type: 'number', description: 'What reached the platform after its commission, in dollars, as You receive on Eldorado. The site turns it into euros at the rate of the day.' }, replaces,
    }, ['op']),
  tool('propose_booking', "Shows a card for the shared computer: new hours on one day or several of one week, a move of the person's own booking, or its deletion. For edit give id and all of dates (one), from and to.",
    {
      op, id: { type: 'string', description: 'For edit and delete: the booking from list_bookings' }, dates: { type: 'array', items: { type: 'string' }, description: 'Days, YYYY-MM-DD, all in one week' },
      from: time('Start'), to: time('End; at or before the start means the next day'), replaces,
    }, ['op']),
];
