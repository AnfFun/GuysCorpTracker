import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { kyivAt } from '../lib/dates';
import type { Booking } from '../lib/types';
import { M, V, baseData } from '../test/fixtures';
import { bookingProblems, removeBooking, rowsOf, storeBooking } from './bookingActions';

const saveBooking = vi.fn(), addBookings = vi.fn(), deleteBookings = vi.fn(), deleteRow = vi.fn(), restoreRow = vi.fn();
vi.mock('../data/api', () => ({
  saveBooking: (...a: unknown[]) => saveBooking(...a), addBookings: (...a: unknown[]) => addBookings(...a), deleteBookings: (...a: unknown[]) => deleteBookings(...a),
  deleteRow: (...a: unknown[]) => deleteRow(...a), restoreRow: (...a: unknown[]) => restoreRow(...a),
}));

const bk = (id: string, profile_id: string, date: string, from: number, len: number): Booking => ({ id, profile_id, starts_at: kyivAt(date, from), ends_at: kyivAt(date, from + len) });
const ctx = { reload: vi.fn(), show: vi.fn() };
const now = Date.parse('2026-12-31T16:10:00Z'); // Thursday, 18:10 in Kyiv
const world = (bookings: Booking[]) => ({ bookings, profiles: baseData().profiles, meId: M, now });

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ['Date'] });
  saveBooking.mockReset().mockImplementation(async (b) => ({ profile_id: M, ...b }));
  addBookings.mockReset().mockImplementation(async (rows: object[]) => rows.map((r, i) => ({ id: `new${i}`, profile_id: M, ...r })));
  deleteBookings.mockReset();
  deleteRow.mockReset().mockResolvedValue({ id: 'mine' });
  restoreRow.mockReset();
  ctx.reload.mockReset().mockResolvedValue(null);
  ctx.show.mockReset();
});
afterEach(() => vi.useRealTimers());

test('21:00 for three hours ends at midnight, for five at 02:00 the next day', () => {
  expect(rowsOf({ dates: ['2027-01-01'], from: 1260, len: 180 })).toEqual([{ starts_at: kyivAt('2027-01-01', 1260), ends_at: kyivAt('2027-01-02', 0) }]);
  expect(rowsOf({ dates: ['2027-01-01'], from: 1260, len: 300 })[0].ends_at).toBe(kyivAt('2027-01-02', 120));
});

test('a problem names the day and who has it; a free day has none', () => {
  const his = bk('his', V, '2027-01-01', 1080, 180);
  expect(bookingProblems({ dates: ['2027-01-01', '2027-01-02'], from: 1080, len: 180 }, null, world([his])))
    .toEqual([{ date: '2027-01-01', text: 'Vlad has it 18:00–21:00.' }]);
});

test('a new booking cannot start in the past, but the half hour that runs can be booked', () => {
  expect(bookingProblems({ dates: ['2026-12-31'], from: 1050, len: 60 }, null, world([]))).toEqual([{ date: '2026-12-31', text: 'This time has already passed.' }]);
  expect(bookingProblems({ dates: ['2026-12-31'], from: 1080, len: 60 }, null, world([]))).toEqual([]);
});

test('a booking does not clash with itself', () => {
  const mine = bk('mine', M, '2027-01-01', 1080, 180);
  expect(bookingProblems({ dates: ['2027-01-01'], from: 1140, len: 180 }, mine, world([mine]))).toEqual([]);
});

test('several days are booked at once, and undo takes them all back', async () => {
  const saved = await storeBooking({ dates: ['2027-01-04', '2027-01-05'], from: 1200, len: 180 }, null, ctx);
  expect(saved.map((b) => b.id)).toEqual(['new0', 'new1']);
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toBe('Booked 2 days, 20:00–23:00');
  await undo();
  expect(deleteBookings).toHaveBeenCalledWith(['new0', 'new1']);
});

test('a moved booking says where it went and has no undo', async () => {
  await storeBooking({ dates: ['2027-01-01'], from: 1260, len: 180 }, bk('mine', M, '2027-01-01', 1080, 180), ctx);
  expect(saveBooking).toHaveBeenCalledWith({ id: 'mine', starts_at: kyivAt('2027-01-01', 1260), ends_at: kyivAt('2027-01-02', 0) });
  expect(ctx.show).toHaveBeenCalledWith(expect.stringMatching(/^Moved to .*, 21:00–00:00$/));
});

test('time that is over is refused before it is sent', async () => {
  await expect(storeBooking({ dates: ['2026-12-31'], from: 600, len: 60 }, bk('mine', M, '2026-12-31', 1200, 60), ctx)).rejects.toThrow('This time has already passed.');
  expect(saveBooking).not.toHaveBeenCalled();
});

test('a deleted booking can be put back', async () => {
  await removeBooking(bk('mine', M, '2027-01-01', 1080, 180), ctx);
  expect(deleteRow).toHaveBeenCalledWith('pc_bookings', 'mine');
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toMatch(/^Booking deleted: /);
  await undo();
  expect(restoreRow).toHaveBeenCalledWith('pc_bookings', { id: 'mine' });
});
