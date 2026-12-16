import { expect, test } from 'vitest';
import { addDays, kyivDateOf, kyivToday } from './dates';

test('a timestamp just after Kyiv midnight belongs to the next Kyiv day', () => {
  expect(kyivDateOf('2026-12-15T22:30:00Z')).toBe('2026-12-16');
});

test('kyivToday uses Kyiv summer time', () => {
  expect(kyivToday(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-02');
});

test('addDays crosses a year boundary', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});
