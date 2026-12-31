import { expect, test, vi } from 'vitest';
import { env, world } from '../test/assistant';
import { PVE, PVP } from '../test/fixtures';
import { PROPOSE, rateDay } from './propose';
import { READ } from './read';
import type { Card, ToolAnswer, ToolEnv } from './types';

const api = vi.hoisted(() => new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, { get: (t, k: string) => (t[k] ??= vi.fn()), has: () => true }));
vi.mock('../data/api', () => ({ saveDeal: api.saveDeal, deleteRow: api.deleteRow, restoreRow: api.restoreRow, saveBooking: api.saveBooking, addBookings: api.addBookings, deleteBookings: api.deleteBookings }));

const deal = (input: object, over: Partial<ToolEnv> = {}) => PROPOSE.propose_deal(input, env(over));
const book = (input: object, over: Partial<ToolEnv> = {}) => PROPOSE.propose_booking(input, env(over));
const card = (a: ToolAnswer): Card => { if (!a.card) throw new Error(a.content); return a.card; };
const NEW = { op: 'add', bot: 'EU-PVE-Alliance', platform: 'eldorado', gold: 300, amount_eur: 33 };

test('a new deal becomes a card, today when nobody names the day', () => {
  const a = deal(NEW);
  expect(card(a)).toEqual({ id: 'c1', state: 'open', action: { type: 'deal', op: 'add', deal: null, draft: { bot_id: PVE, platform: 'eldorado', date: '2026-12-31', gold: 300, amount: 33 } } });
  expect(JSON.parse(a.content)).toEqual({ card: 'c1', shown: true, saved: false });
});

test('without a bot, a platform, gold or the amount there is no card, and all that is missing is named', () => {
  const a = deal({ op: 'add', gold: 300 });
  expect(a.card).toBeUndefined();
  expect(a).toMatchObject({ isError: true, content: expect.stringMatching(/bot.*platform.*amount_eur/) });
});

test('a future day, a made-up day, nothing or less than nothing are refused', () => {
  for (const bad of [{ date: '2027-01-01' }, { date: '2026-02-30' }, { gold: 0 }, { gold: -5 }, { amount_eur: 0.001 }, { gold: '300' }, { platform: 'playerauctions' }, { bot: 'EU-PVP-Horde' }]) {
    const a = deal({ ...NEW, ...bad });
    expect([bad, a.isError, a.card]).toEqual([bad, true, undefined]);
  }
});

test('an archived bot gets no new deals', () => {
  const data = world();
  data.bots[1].archived_at = '2026-12-01T00:00:00Z';
  expect(deal(NEW, { data })).toMatchObject({ isError: true, content: expect.stringContaining('Active bots: EU-PVP-Alliance.') });
});

test('the same deal within 7 days gets a warning, further away none', () => {
  const data = world();
  data.deals = [{ ...data.deals[1], gold_qty: 300, amount_eur: 33, occurred_at: '2026-12-24T10:00:00Z' }];
  expect(card(deal(NEW, { data })).warning).toBe('Looks like the deal of 24 Dec: 300 g, €33.00.');
  data.deals[0].occurred_at = '2026-12-23T10:00:00Z';
  expect(card(deal(NEW, { data })).warning).toBeUndefined();
  data.deals[0] = { ...data.deals[0], occurred_at: '2026-12-24T10:00:00Z', platform: 'g2g' };
  expect(card(deal(NEW, { data })).warning).toBeUndefined();
});

test('a second unsaved card of the same deal gets a warning, a corrected one does not', () => {
  const first = card(deal(NEW));
  expect(card(deal(NEW, { cards: [first] })).warning).toBe('There is another unsaved card with the same deal.');
  expect(card(deal({ ...NEW, replaces: 'c1' }, { cards: [first] })).warning).toBeUndefined();
  expect(card(deal(NEW, { cards: [{ ...first, state: 'replaced' }] })).warning).toBeUndefined();
});

test('a correction takes the place of the card it names, if that one still waits', () => {
  const first = card(deal(NEW));
  expect(deal({ ...NEW, gold: 350, replaces: 'c1' }, { cards: [first] })).toMatchObject({ replaces: 'c1', card: { id: 'c2' } });
  expect(deal({ ...NEW, replaces: 'c1' }, { cards: [{ ...first, state: 'saved' }] })).toMatchObject({ isError: true, content: expect.stringContaining('already saved') });
  expect(deal({ ...NEW, replaces: 'c9' }, { cards: [first] }).isError).toBe(true);
});

test('a change keeps what was not named; without a change there is no card', () => {
  expect(card(deal({ op: 'edit', id: 'd2', gold: 350 })).action).toMatchObject({ op: 'edit', deal: { id: 'd2' }, draft: { bot_id: PVP, platform: 'g2g', date: '2026-12-30', gold: 350, amount: 21 } });
  expect(deal({ op: 'edit', id: 'd2', gold: 200 })).toMatchObject({ isError: true });
  expect(deal({ op: 'edit', id: 'nope', gold: 200 })).toMatchObject({ isError: true });
  expect(deal({ op: 'edit', gold: 200 })).toMatchObject({ isError: true });
});

test('a deletion holds the deal it deletes', () => {
  expect(card(deal({ op: 'delete', id: 'd1' })).action).toMatchObject({ type: 'deal', op: 'delete', deal: { id: 'd1' } });
});

test('21:00 to 00:00 is three hours', () => {
  expect(card(book({ op: 'add', dates: ['2027-01-01'], from: '21:00', to: '00:00' })).action).toEqual({ type: 'booking', op: 'add', booking: null, draft: { dates: ['2027-01-01'], from: 1260, len: 180 } });
  expect(card(book({ op: 'add', dates: ['2027-01-04'], from: '22:00', to: '02:30' })).action).toMatchObject({ draft: { from: 1320, len: 270 } });
});

test('several days of one week go on one card, in order and once each', () => {
  expect(card(book({ op: 'add', dates: ['2027-01-06', '2027-01-04', '2027-01-06'], from: '20:00', to: '23:00' })).action).toMatchObject({ draft: { dates: ['2027-01-04', '2027-01-06'] } });
  expect(book({ op: 'add', dates: ['2027-01-03', '2027-01-04'], from: '20:00', to: '23:00' })).toMatchObject({ isError: true, content: expect.stringContaining('one week') });
});

test('taken, past, off-step and too distant hours are refused with the reason', () => {
  const why = (input: object) => { const a = book({ op: 'add', ...input }); expect(a.card).toBeUndefined(); expect(a.isError).toBe(true); return a.content; };
  expect(why({ dates: ['2027-01-01'], from: '19:00', to: '22:00' })).toContain('Vlad has it 18:00–21:00');
  expect(why({ dates: ['2026-12-31'], from: '10:00', to: '12:00' })).toContain('already passed');
  expect(why({ dates: ['2027-01-04'], from: '10:10', to: '12:00' })).toContain('half hour');
  expect(why({ dates: ['2027-01-11'], from: '10:00', to: '12:00' })).toContain('2027-01-10');
  expect(why({ dates: [], from: '10:00', to: '12:00' })).toContain('dates');
  expect(why({ dates: ['2027-01-04'], from: '10:00' })).toContain('to');
});

test('a power cut in the hours is a warning, and unknown days are told to the model', () => {
  const data = world();
  const a = book({ op: 'add', dates: ['2027-01-01'], from: '13:00', to: '17:00' }, { data });
  expect(card(a).warning).toBe('There is a power cut in this time: 14:00–16:00.');
  expect(JSON.parse(book({ op: 'add', dates: ['2027-01-04'], from: '13:00', to: '17:00' }).content).power_unknown_for).toEqual(['2027-01-04']);
});

test("your own booking moves without clashing with itself; someone else's can't be touched", () => {
  expect(card(book({ op: 'edit', id: 'b3', dates: ['2027-01-03'], from: '13:00', to: '16:00' })).action).toMatchObject({ booking: { id: 'b3' }, draft: { dates: ['2027-01-03'], from: 780, len: 180 } });
  // Only the start moves: it stays as long as it was.
  expect(card(book({ op: 'edit', id: 'b3', from: '13:00' })).action).toMatchObject({ draft: { from: 780, len: 180 } });
  expect(book({ op: 'edit', id: 'b1', from: '13:00', to: '16:00' })).toMatchObject({ isError: true, content: expect.stringContaining('Vlad') });
  expect(book({ op: 'delete', id: 'b2' })).toMatchObject({ isError: true, content: expect.stringContaining('Bogdan') });
  expect(card(book({ op: 'delete', id: 'b3' })).action).toMatchObject({ op: 'delete', booking: { id: 'b3' } });
});

test('no tool writes', () => {
  const e = env();
  for (const [name, input] of Object.entries({
    get_overview: {}, list_deals: {}, list_expenses: {}, list_payouts: {}, list_bookings: {}, find_free_time: { from: '2027-01-01', to: '2027-01-02', minutes: 60 },
    propose_deal: NEW, propose_booking: { op: 'add', dates: ['2027-01-04'], from: '10:00', to: '12:00' },
  })) expect([name, { ...READ, ...PROPOSE }[name](input, e).isError]).toEqual([name, undefined]);
  for (const fn of ['saveDeal', 'deleteRow', 'restoreRow', 'saveBooking', 'addBookings', 'deleteBookings']) expect(api[fn]).not.toHaveBeenCalled();
});

const SALE = { op: 'add', bot: 'EU-PVE-Alliance', platform: 'g2g', gold: 500, date: '2026-12-30' };

test("G2G's price before commission becomes what arrives, and the card shows how", () => {
  const a = deal({ ...SALE, price_before_commission_eur: 27.75 });
  expect(card(a)).toMatchObject({ note: '€27.75 − 9.99% commission = €24.98', action: { draft: { amount: 24.98 } } });
  expect(JSON.parse(a.content).amount_eur).toBe(24.98);
  // As the partners entered them by hand.
  for (const [price, net] of [[38.5, 34.65], [33, 29.7], [22.4, 20.16], [17.4, 15.66], [21.2, 19.08], [22.8, 20.52], [34.8, 31.32], [7.8, 7.02]]) {
    expect(card(deal({ ...SALE, price_before_commission_eur: price })).action).toMatchObject({ draft: { amount: net } });
  }
});

test("only G2G's commission is known", () => {
  expect(deal({ ...SALE, platform: 'eldorado', price_before_commission_eur: 27.75 })).toMatchObject({ isError: true, content: expect.stringContaining('after commission') });
});

test('dollars become euros at the rate of the day, and the card shows how', () => {
  expect(card(deal({ ...SALE, platform: 'eldorado', gold: 300, amount_usd: 17.06 }))).toMatchObject({ note: '$17.06 × 0.94366 = €16.10, ECB rate of 30 Dec', action: { draft: { amount: 16.1 } } });
});

test('without a rate the euros are asked for', () => {
  for (const usd of [null, undefined]) expect(deal({ ...SALE, amount_usd: 17.06 }, { usd })).toMatchObject({ isError: true, content: expect.stringContaining('in euros') });
});

test('one amount at a time, and an amount in euros needs no working out', () => {
  expect(deal({ ...SALE, amount_eur: 24.98, price_before_commission_eur: 27.75 }).isError).toBe(true);
  expect(card(deal({ ...SALE, amount_eur: 24.98 })).note).toBeUndefined();
});

test('a change can be given in either way too', () => {
  expect(card(deal({ op: 'edit', id: 'd2', price_before_commission_eur: 27.75 })).action).toMatchObject({ draft: { amount: 24.98, gold: 200 } });
  expect(deal({ op: 'edit', id: 'd1', price_before_commission_eur: 27.75 }).isError).toBe(true);
});

test('the rate is needed only for dollars, for the day of the deal', () => {
  const day = (input: object, name = 'propose_deal') => rateDay(name, input, env());
  expect(day({ ...SALE, amount_usd: 17.06 })).toBe('2026-12-30');
  expect(day({ op: 'add', amount_usd: 17.06 })).toBe('2026-12-31');
  expect(day({ op: 'edit', id: 'd1', amount_usd: 17.06 })).toBe('2026-12-29');
  expect(day({ op: 'add', amount_usd: 17.06, date: '2027-05-01' })).toBeNull();
  expect(day({ op: 'add', amount_usd: 17.06, date: 'yesterday' })).toBeNull();
  expect(day({ ...SALE, amount_eur: 5 })).toBeNull();
  expect(day({ amount_usd: 5 }, 'list_deals')).toBeNull();
  expect(rateDay('propose_deal', null, env())).toBeNull();
});
