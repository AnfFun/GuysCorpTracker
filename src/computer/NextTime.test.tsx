import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Power } from '../data/power';
import { kyivAt } from '../lib/dates';
import { M, V, baseData, max } from '../test/fixtures';
import { NextTime } from './NextTime';

let data: AllData;
let power: Power | null;
vi.mock('../data/PowerProvider', () => ({ usePower: () => ({ power, failed: false }) }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));

const bk = (id: string, profile_id: string, date: string, from: number, len: number) =>
  ({ id, profile_id, starts_at: kyivAt(date, from * 60), ends_at: kyivAt(date, (from + len) * 60) });

beforeEach(() => {
  // Monday 28 December 2026, 12:00 in Kyiv.
  vi.useFakeTimers({ now: new Date('2026-12-28T10:00:00Z'), toFake: ['Date'] });
  data = baseData();
  power = null;
});
afterEach(() => vi.useRealTimers());

const box = () => {
  render(<MemoryRouter><NextTime /></MemoryRouter>);
  return screen.getByTestId('next-time');
};

test('shows your next booking and how soon it is, with the computer now', () => {
  data.bookings = [bk('a', V, '2026-12-28', 14, 2), bk('b', M, '2026-12-28', 18, 4)];
  const el = box();
  expect(el).toHaveTextContent('Today, 18:00–22:00');
  expect(el).toHaveTextContent('in 6 h');
  expect(el).toHaveTextContent('Free now until 14:00, then Vlad');
});

test('says when your time is running', () => {
  data.bookings = [bk('b', M, '2026-12-28', 11, 3)];
  expect(box()).toHaveTextContent('Now, until 14:00');
});

test("someone else's booking is not yours: offers to book", () => {
  data.bookings = [bk('a', V, '2026-12-28', 11, 3)];
  const el = box();
  expect(el).toHaveTextContent('Nothing booked');
  expect(el).toHaveTextContent('Vlad is on it until 14:00, then free');
  expect(screen.getByRole('link', { name: 'Book' })).toHaveAttribute('href', '/computer');
});

test('does not call the computer simply free while there is no power', () => {
  power = { cuts: [{ starts_at: kyivAt('2026-12-28', 600), ends_at: kyivAt('2026-12-28', 780) }], days: ['2026-12-28'], updatedAt: '2026-12-28T09:00:00+02:00', stale: false };
  expect(box()).toHaveTextContent('Free, but no power until 13:00');
});

test('warns when the power goes off during your next time', () => {
  data.bookings = [bk('b', M, '2026-12-28', 18, 4)];
  const cut = (from: number, to: number) => ({ starts_at: kyivAt('2026-12-28', from * 60), ends_at: kyivAt('2026-12-28', to * 60) });
  power = { cuts: [cut(7, 11), cut(17, 18), cut(20, 21)], days: ['2026-12-28'], updatedAt: '2026-12-28T09:00:00+02:00', stale: false };
  expect(box()).toHaveTextContent('No power 20:00–21:00');
});
