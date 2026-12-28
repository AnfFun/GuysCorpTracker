import { expect, test } from 'vitest';
import { B, M, V } from '../test/fixtures';
import { kyivAt, kyivMinutes, weekStart } from './dates';
import { clash, dayBlocks, dayLabel, hm, nextOf, pcNow, shift, span, wait } from './schedule';
import type { Booking } from './types';

let n = 0;
/** A booking by Kyiv wall clock: from `date` at `from` minutes for `len` minutes. */
const bk = (profile_id: string, date: string, from: number, len: number): Booking =>
  ({ id: `b${++n}`, profile_id, starts_at: kyivAt(date, from), ends_at: kyivAt(date, from + len) });
const h = (x: number) => x * 60;
const at = (date: string, minutes: number) => Date.parse(kyivAt(date, minutes));

test('kyivAt gives the instant of a Kyiv wall-clock time, in winter, in summer and past midnight', () => {
  expect(kyivAt('2026-12-28', h(18))).toBe('2026-12-28T16:00:00.000Z');
  expect(kyivAt('2026-07-01', h(18))).toBe('2026-07-01T15:00:00.000Z');
  expect(kyivAt('2026-12-31', h(26))).toBe('2027-01-01T00:00:00.000Z');
});

test('kyivAt keeps the wall clock on the days the clocks change', () => {
  expect(kyivAt('2027-03-28', 0)).toBe('2027-03-27T22:00:00.000Z');
  expect(kyivAt('2027-03-28', h(18))).toBe('2027-03-28T15:00:00.000Z');
  expect(kyivAt('2027-10-31', 0)).toBe('2027-10-30T21:00:00.000Z');
  expect(kyivAt('2027-10-31', h(18))).toBe('2027-10-31T16:00:00.000Z');
});

test('kyivMinutes counts from Kyiv midnight', () => {
  expect(kyivMinutes('2026-12-28T16:30:00Z')).toBe(h(18) + 30);
  expect(kyivMinutes('2026-12-27T22:00:00Z')).toBe(0);
});

test('a week starts on Monday', () => {
  expect(weekStart('2026-12-28')).toBe('2026-12-28');
  expect(weekStart('2027-01-03')).toBe('2026-12-28');
  expect(weekStart('2027-01-04')).toBe('2027-01-04');
});

test('a booking past midnight lies on both days', () => {
  const b = bk(V, '2026-12-29', h(20), h(6));
  expect(dayBlocks([b], '2026-12-28')).toEqual([]);
  expect(dayBlocks([b], '2026-12-29')).toEqual([{ b, from: h(20), to: h(24) }]);
  expect(dayBlocks([b], '2026-12-30')).toEqual([{ b, from: 0, to: h(2) }]);
});

test('a booking that ends at midnight stays on its own day', () => {
  const b = bk(V, '2026-12-29', h(20), h(4));
  expect(dayBlocks([b], '2026-12-29')).toEqual([{ b, from: h(20), to: h(24) }]);
  expect(dayBlocks([b], '2026-12-30')).toEqual([]);
});

test('bookings clash when they share time, not when they touch', () => {
  const b = bk(V, '2026-12-28', h(18), h(4));
  const hit = (from: number, to: number, except?: string) => clash([b], kyivAt('2026-12-28', from), kyivAt('2026-12-28', to), except);
  expect(hit(h(16), h(18))).toBeUndefined();
  expect(hit(h(22), h(23))).toBeUndefined();
  expect(hit(h(17), h(18) + 30)).toBe(b);
  expect(hit(h(19), h(20))).toBe(b);
  expect(hit(h(10), h(24))).toBe(b);
  expect(hit(h(19), h(23), b.id)).toBeUndefined();
});

test('the computer is free until the next booking', () => {
  const next = bk(V, '2026-12-28', h(18), h(4));
  expect(pcNow([next], at('2026-12-28', h(12)))).toEqual({ busy: null, until: next.starts_at, next });
  expect(pcNow([], at('2026-12-28', h(12)))).toEqual({ busy: null, until: null, next: null });
});

test('a booked computer is busy until the booking ends; what starts right then comes next', () => {
  const now = bk(V, '2026-12-28', h(18), h(4)), then = bk(M, '2026-12-28', h(22), h(2)), later = bk(B, '2026-12-29', h(9), h(2));
  expect(pcNow([now, then], at('2026-12-28', h(18)))).toEqual({ busy: now, until: now.ends_at, next: then });
  expect(pcNow([now, later], at('2026-12-28', h(19)))).toEqual({ busy: now, until: now.ends_at, next: null });
  expect(pcNow([now], at('2026-12-28', h(22)))).toEqual({ busy: null, until: null, next: null });
});

test('two bookings of one partner in a row count as one stretch', () => {
  const a = bk(V, '2026-12-28', h(18), h(2)), b = bk(V, '2026-12-28', h(20), h(2));
  expect(pcNow([a, b], at('2026-12-28', h(19)))).toEqual({ busy: a, until: b.ends_at, next: null });
});

test("your next booking is the one running or coming, never someone else's or a past one", () => {
  const past = bk(M, '2026-12-28', h(8), h(1)), his = bk(V, '2026-12-28', h(12), h(1)), mine = bk(M, '2026-12-28', h(18), h(4));
  const all = [past, his, mine];
  expect(nextOf(all, M, at('2026-12-28', h(10)))).toBe(mine);
  expect(nextOf(all, M, at('2026-12-28', h(20)))).toBe(mine);
  expect(nextOf(all, M, at('2026-12-28', h(22)))).toBeUndefined();
  expect(nextOf(all, B, at('2026-12-28', h(10)))).toBeUndefined();
});

test('days and stretches read naturally', () => {
  expect(dayLabel('2026-12-28', '2026-12-28')).toBe('Today');
  expect(dayLabel('2026-12-29', '2026-12-28')).toBe('Tomorrow');
  expect(dayLabel('2027-01-01', '2026-12-28')).toBe('Fri 1 Jan');
  expect(span(bk(V, '2026-12-29', h(20), h(6)))).toBe('20:00–02:00');
  expect(wait(200 * 60000)).toBe('in 3 h 20 min');
  expect(wait(120 * 60000)).toBe('in 2 h');
  expect(wait(30 * 60000)).toBe('in 30 min');
  expect(wait(20000)).toBe('in 1 min');
  expect(wait(50 * 3600000)).toBe('');
  expect(hm(24 * 60)).toBe('24 h');
});

test('a shifted booking keeps its length, also over midnight and into another day', () => {
  const b = bk(M, '2026-12-29', h(20), h(6));
  expect(shift(b, h(-21))).toEqual({ starts_at: '2026-12-28T21:00:00.000Z', ends_at: '2026-12-29T03:00:00.000Z' });
  expect(shift(b, h(38) + 30)).toEqual({ starts_at: '2026-12-31T08:30:00.000Z', ends_at: '2026-12-31T14:30:00.000Z' });
});

test('a booking shifted by a day keeps its wall-clock time when the clocks change', () => {
  const b = bk(M, '2027-03-27', h(18), h(2));
  expect(shift(b, h(24))).toEqual({ starts_at: '2027-03-28T15:00:00.000Z', ends_at: '2027-03-28T17:00:00.000Z' });
});
