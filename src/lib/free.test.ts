import { expect, test } from 'vitest';
import { M, V } from '../test/fixtures';
import { kyivAt } from './dates';
import { clip, gaps, slotIn, usual } from './free';
import type { Times } from './schedule';
import type { Booking } from './types';

const D = '2026-12-29', h = (x: number) => x * 60;
const t = (from: number, to: number, date = D): Times => ({ starts_at: kyivAt(date, h(from)), ends_at: kyivAt(date, h(to)) });
const bk = (id: string, profile_id: string, from: number, to: number, x: Partial<Booking> = {}): Booking => ({ id, profile_id, ...t(from, to), ...x });

test('free time is what is left between bookings and power cuts, in any order and overlapping', () => {
  expect(gaps(t(0, 24), [t(20, 26), t(7, 11), t(10, 12)])).toEqual([t(0, 7), t(12, 20)]);
});

test('a day with nothing on it is free from end to end, a full one has no free time', () => {
  expect(gaps(t(0, 24), [])).toEqual([t(0, 24)]);
  expect(gaps(t(0, 24), [t(-1, 13), t(13, 25)])).toEqual([]);
});

test('gaps shorter than asked are left out', () => {
  expect(gaps(t(12, 24), [t(12.5, 18), t(20, 24)], 60)).toEqual([t(18, 20)]);
});

test('free time starts and ends on the half hour, as bookings do', () => {
  const cut = { starts_at: '2026-12-29T15:10:00.000Z', ends_at: '2026-12-29T16:20:00.000Z' }; // 17:10–18:20
  expect(gaps(t(12, 24), [cut])).toEqual([t(12, 17), t(18.5, 24)]);
});

test('a range that is already over has no free time', () => {
  expect(gaps({ starts_at: kyivAt(D, h(24)), ends_at: kyivAt(D, h(24)) }, [t(3, 4)])).toEqual([]);
});

test('only the shared part of a power cut counts', () => {
  expect(clip([t(7, 11), t(22, 25)], t(20, 23))).toEqual([t(22, 23)]);
});

test('the usual hours are those of the booking someone made last', () => {
  const made = (x: string) => ({ created_at: `2026-12-2${x}T10:00:00Z` });
  const all = [bk('a', M, 18, 22, made('6')), bk('b', M, 9, 12, made('5')), bk('c', V, 1, 2, made('7'))];
  expect(usual(all, M)).toEqual({ from: h(18), len: h(4) });
  expect(usual([], M)).toEqual({ from: h(18), len: h(2) });
});

test('a day opens at the usual hours when they are free', () => {
  expect(slotIn(D, [t(0, 24)], [], { from: h(20), len: h(6) })).toEqual({ date: D, from: h(20), len: h(6) });
});

test('when the usual hours are taken, it opens on the free window, six hours of it at most', () => {
  const taken = [t(17, 21)], windows = [t(12, 17), t(21, 24)];
  expect(slotIn(D, windows, taken, { from: h(18), len: h(4) })).toEqual({ date: D, from: h(12), len: h(5) });
  expect(slotIn(D, [t(0, 17)], taken, { from: h(18), len: h(4) })).toEqual({ date: D, from: 0, len: h(6) });
});

test('usual hours that run into the next day must be free there too', () => {
  expect(slotIn(D, [t(12, 24)], [t(25, 27)], { from: h(20), len: h(6) })).toEqual({ date: D, from: h(12), len: h(6) });
});
