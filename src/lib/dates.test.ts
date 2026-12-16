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

test('kyivMoment puts the current Kyiv time on the chosen Kyiv day', async () => {
  const { kyivMoment } = await import('./dates');
  const iso = kyivMoment('2026-12-10', new Date('2026-12-16T08:30:00Z'));
  expect(iso).toBe('2026-12-10T08:30:00.000Z');
  expect(kyivDateOf(kyivMoment('2026-12-10', new Date('2026-12-16T22:45:00Z')))).toBe('2026-12-10');
});

test('a back-dated deal keeps its Kyiv day across a summer-time change', async () => {
  const { kyivMoment, kyivTimeOf } = await import('./dates');
  const summer = kyivMoment('2026-07-01', new Date('2026-12-16T21:30:00Z'));
  expect(kyivDateOf(summer)).toBe('2026-07-01');
  expect(kyivTimeOf(summer)).toBe('23:30');
  const winter = kyivMoment('2026-03-01', new Date('2026-07-15T21:15:00Z'));
  expect(kyivDateOf(winter)).toBe('2026-03-01');
  expect(kyivTimeOf(winter)).toBe('00:15');
});
