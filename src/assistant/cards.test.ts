import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { env, world } from '../test/assistant';
import { cardText, saveCard, staleReason } from './cards';
import { PROPOSE } from './propose';
import type { Card } from './types';

const api = vi.hoisted(() => ({ saveDeal: vi.fn(), deleteRow: vi.fn(), restoreRow: vi.fn(), saveBooking: vi.fn(), addBookings: vi.fn(), deleteBookings: vi.fn() }));
vi.mock('../data/api', () => api);

const made = (tool: 'propose_deal' | 'propose_booking', input: object): Card => { const a = PROPOSE[tool](input, env()); if (!a.card) throw new Error(a.content); return a.card; };
const NEW = { op: 'add', bot: 'EU-PVE-Alliance', platform: 'eldorado', gold: 300, amount_eur: 33 };

let data: AllData, card: Card;
const set = (p: Partial<Card>) => { card = { ...card, ...p }; };
const show = vi.fn();
const ctx = () => ({ data, reload: vi.fn(async () => data), show });

beforeEach(() => {
  data = world();
  show.mockReset();
  for (const f of Object.values(api)) f.mockReset();
  api.saveDeal.mockResolvedValue({ id: 'new' });
  api.deleteRow.mockImplementation(async (_t, id) => ({ id }));
  api.addBookings.mockResolvedValue([{ id: 'nb' }]);
});

test('a new deal is spelled out', () => {
  expect(cardText(made('propose_deal', NEW), data)).toEqual({
    title: 'New deal', button: 'Add deal',
    lines: [{ label: 'Bot', now: 'EU-PVE-Alliance' }, { label: 'Platform', now: 'Eldorado' }, { label: 'Date', now: '31 Dec 2026' }, { label: 'Gold', now: '300 g' }, { label: 'Final amount', now: '€33.00' }],
  });
});

test('a change shows only what changes', () => {
  expect(cardText(made('propose_deal', { op: 'edit', id: 'd2', gold: 350.5 }), data)).toEqual({ title: 'Edit deal', button: 'Save deal', lines: [{ label: 'Gold', was: '200 g', now: '350.5 g' }] });
  expect(cardText(made('propose_booking', { op: 'edit', id: 'b3', from: '13:00', to: '16:00' }), data))
    .toEqual({ title: 'Move the booking', button: 'Save', lines: [{ label: 'Time', was: '12:00–15:00', now: '13:00–16:00' }] });
});

test('a deletion says what will be gone', () => {
  expect(cardText(made('propose_deal', { op: 'delete', id: 'd1' }), data)).toMatchObject({ title: 'Delete deal', button: 'Delete', lines: expect.arrayContaining([{ label: 'Final amount', now: '€14.50' }]) });
  expect(cardText(made('propose_booking', { op: 'delete', id: 'b3' }), data)).toEqual({ title: 'Delete the booking', button: 'Delete', lines: [{ label: 'Day', now: 'Sun 3 Jan' }, { label: 'Time', now: '12:00–15:00' }] });
});

test('hours on one day and on several', () => {
  expect(cardText(made('propose_booking', { op: 'add', dates: ['2027-01-01'], from: '21:00', to: '00:00' }), data))
    .toEqual({ title: 'Book the computer', button: 'Book', lines: [{ label: 'Day', now: 'Fri 1 Jan' }, { label: 'Time', now: '21:00–00:00, 3 h' }] });
  expect(cardText(made('propose_booking', { op: 'add', dates: ['2027-01-04', '2027-01-06'], from: '20:00', to: '23:00' }), data))
    .toMatchObject({ button: 'Book 2 days', lines: [{ label: 'Days', now: 'Mon 4 Jan, Wed 6 Jan' }, { label: 'Time', now: '20:00–23:00, 3 h' }] });
});

test('pressing the button saves, and Undo in the toast marks the card', async () => {
  card = made('propose_deal', NEW);
  await saveCard(card, ctx(), set);
  expect(api.saveDeal).toHaveBeenCalledWith(expect.objectContaining({ gold_qty: 300, amount_eur: 33, platform: 'eldorado' }));
  expect(card.state).toBe('saved');
  const [text, undo] = show.mock.calls[0];
  expect(text).toBe('Deal of €33.00 added');
  await undo();
  expect(api.deleteRow).toHaveBeenCalledWith('deals', 'new');
  expect(card.state).toBe('undone');
});

test('two quick presses save once', async () => {
  card = made('propose_deal', NEW);
  const same = card;
  await Promise.all([saveCard(same, ctx(), set), saveCard(same, ctx(), set)]);
  expect(api.saveDeal).toHaveBeenCalledTimes(1);
});

test('a card that is not open is not saved', async () => {
  for (const state of ['saved', 'changed', 'undone', 'replaced', 'saving'] as const) {
    card = { ...made('propose_deal', NEW), state };
    await saveCard(card, ctx(), set);
  }
  expect(api.saveDeal).not.toHaveBeenCalled();
});

test('a deal changed or deleted by someone since is not overwritten', async () => {
  card = made('propose_deal', { op: 'edit', id: 'd2', gold: 350 });
  expect(staleReason(card, data)).toBeNull();
  data.deals[0].amount_eur = 22;
  await saveCard(card, ctx(), set);
  expect(card).toMatchObject({ state: 'open', error: 'This deal was changed in the meantime.' });
  data.deals.shift();
  expect(staleReason(card, data)).toBe('This deal was deleted in the meantime.');
  card = made('propose_booking', { op: 'delete', id: 'b3' });
  data.bookings.pop();
  await saveCard(card, ctx(), set);
  expect(card.error).toBe('This booking was deleted in the meantime.');
  expect(api.saveDeal).not.toHaveBeenCalled();
  expect(api.deleteRow).not.toHaveBeenCalled();
});

test('a refusal of the database stays on the card, which can be pressed again', async () => {
  api.saveDeal.mockRejectedValueOnce(new Error('Failed to fetch'));
  card = made('propose_deal', NEW);
  await saveCard(card, ctx(), set);
  expect(card).toMatchObject({ state: 'open', error: 'Failed to fetch' });
  await saveCard(card, ctx(), set);
  expect(card).toMatchObject({ state: 'saved', error: undefined });
});

test('each kind of card does its own thing', async () => {
  const press = async (c: Card) => { card = c; await saveCard(c, ctx(), set); return card.state; };
  vi.useFakeTimers({ now: env().now, toFake: ['Date'] });
  expect(await press(made('propose_deal', { op: 'delete', id: 'd1' }))).toBe('saved');
  expect(api.deleteRow).toHaveBeenLastCalledWith('deals', 'd1');
  expect(await press(made('propose_booking', { op: 'add', dates: ['2027-01-04'], from: '20:00', to: '23:00' }))).toBe('saved');
  expect(api.addBookings).toHaveBeenCalledTimes(1);
  expect(await press(made('propose_booking', { op: 'edit', id: 'b3', from: '13:00' }))).toBe('saved');
  expect(api.saveBooking).toHaveBeenCalledWith(expect.objectContaining({ id: 'b3' }));
  expect(await press(made('propose_booking', { op: 'delete', id: 'b3' }))).toBe('saved');
  expect(api.deleteRow).toHaveBeenLastCalledWith('pc_bookings', 'b3');
  vi.useRealTimers();
});

const twinOf = (id: string): AllData['deals'][number] => ({ ...data.deals[1], id, occurred_at: '2026-12-31T12:00:00Z', gold_qty: 300, amount_eur: 33 });

test('a deal someone else recorded while the card waited is said before a second one is saved', async () => {
  card = made('propose_deal', NEW);
  expect(card.warning).toBeUndefined();
  data.deals.push(twinOf('vlads'));
  await saveCard(card, ctx(), set);
  expect(api.saveDeal).not.toHaveBeenCalled();
  expect(card).toMatchObject({ state: 'open', warning: 'Looks like the deal of 31 Dec: 300 g, €33.00.' });
  await saveCard(card, ctx(), set);
  expect(api.saveDeal).toHaveBeenCalledTimes(1);
  expect(card.state).toBe('saved');
});

test('when the deal got through but its answer was lost, the second press does not add it again unasked', async () => {
  card = made('propose_deal', NEW);
  api.saveDeal.mockImplementationOnce(async () => { data.deals.push(twinOf('mine')); throw new Error('Failed to fetch'); });
  await saveCard(card, ctx(), set);
  expect(card.error).toBe('Failed to fetch');
  await saveCard(card, ctx(), set);
  expect(api.saveDeal).toHaveBeenCalledTimes(1);
  expect(card).toMatchObject({ state: 'open', error: undefined, warning: 'Looks like the deal of 31 Dec: 300 g, €33.00.' });
});

test('a card that warned already warns again when there is one more', async () => {
  data.deals.push(twinOf('first'));
  const a = PROPOSE.propose_deal(NEW, env({ data }));
  card = a.card!;
  expect(card.warning).toBeDefined();
  api.saveDeal.mockImplementationOnce(async () => { data.deals.push(twinOf('second')); throw new Error('Failed to fetch'); });
  await saveCard(card, ctx(), set);
  await saveCard(card, ctx(), set);
  expect(api.saveDeal).toHaveBeenCalledTimes(1);
  expect(card.warning).toBe('Looks like the deal of 31 Dec: 300 g, €33.00. There are 2 of them.');
});
