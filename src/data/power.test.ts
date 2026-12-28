import { afterEach, expect, test, vi } from 'vitest';
import { loadPower } from './power';

// Both answers as they came on 28 December 2026 at 19:30 in Kyiv, cut down to two queues.
const NOW = Date.parse('2026-12-28T17:30:00Z');
const off = (from: string, to: string) => ({ from, to, type: 'off' });
const koly = (x: object = {}) => ({
  id: 'volyn', fetchedAt: '2026-12-28T19:10:53+02:00', updatedAt: '2026-12-28T15:49:41+02:00', status: 'ok',
  days: [{ date: '2026-12-28', groups: {
    '2.1': [off('08:30', '11:30'), off('17:00', '18:30'), off('22:00', '24:00')],
    '2.2': [off('07:00', '11:30'), off('17:00', '18:30'), off('22:00', '24:00')],
  } }],
  ...x,
});
const outage = (x: object = {}) => [{
  region: 'volynska-oblast', updated_at: '2026-12-28T15:49:41+02:00', status: 'fresh',
  days: {
    '2026-12-28': { '2.2': '111111111111112222222221111111111122211111112222' },
    '2026-12-29': { '2.2': '000000000000000000000000000000000000000000000000' },
  },
  ...x,
}];
const CUTS = [
  { starts_at: '2026-12-28T05:00:00.000Z', ends_at: '2026-12-28T09:30:00.000Z' },
  { starts_at: '2026-12-28T15:00:00.000Z', ends_at: '2026-12-28T16:30:00.000Z' },
  { starts_at: '2026-12-28T20:00:00.000Z', ends_at: '2026-12-28T22:00:00.000Z' },
];

/** Answers for the two sources; undefined means that one is down. */
const serve = (a?: unknown, b?: unknown) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const body = url.includes('koly') ? a : b;
  return body === undefined ? new Response('', { status: 503 }) : new Response(JSON.stringify(body));
}));
afterEach(() => vi.unstubAllGlobals());

test("reads the computer's queue from the first source", async () => {
  serve(koly());
  expect(await loadPower(NOW)).toEqual({ cuts: CUTS, days: ['2026-12-28'], updatedAt: '2026-12-28T15:49:41+02:00', stale: false });
});

test('reads the same from the second source when the first is down; a day of zeros is not published', async () => {
  serve(undefined, outage());
  expect(await loadPower(NOW)).toEqual({ cuts: CUTS, days: ['2026-12-28'], updatedAt: '2026-12-28T15:49:41+02:00', stale: false });
});

test('a source that answers with something else counts as down', async () => {
  serve({ hello: 1 }, outage());
  expect((await loadPower(NOW)).cuts).toEqual(CUTS);
});

test('when the sources differ, the later version of the schedule wins', async () => {
  const later = outage({ updated_at: '2026-12-28T19:27:07+02:00', days: { '2026-12-28': { '2.2': '1'.repeat(48) } } });
  serve(koly(), later);
  expect((await loadPower(NOW)).cuts).toEqual([]);
});

test('a source that has stopped checking gives way to the one that checks', async () => {
  serve(koly({ fetchedAt: '2026-12-28T15:50:00+02:00', updatedAt: '2026-12-28T19:00:00+02:00', days: [] }), outage());
  const p = await loadPower(NOW);
  expect(p.cuts).toEqual(CUTS);
  expect(p.stale).toBe(false);
});

test('when nobody has checked lately, the schedule is marked as stale', async () => {
  serve(koly({ status: 'stale' }), outage({ status: 'stale' }));
  expect((await loadPower(NOW)).stale).toBe(true);
});

test('a cut that runs over midnight is one cut', async () => {
  serve(koly({ days: [
    { date: '2026-12-28', groups: { '2.2': [off('22:00', '24:00')] } },
    { date: '2026-12-29', groups: { '2.2': [off('00:00', '01:30')] } },
  ] }));
  const p = await loadPower(NOW);
  expect(p.cuts).toEqual([{ starts_at: '2026-12-28T20:00:00.000Z', ends_at: '2026-12-28T23:30:00.000Z' }]);
  expect(p.days).toEqual(['2026-12-28', '2026-12-29']);
});

test('fails when both sources are down', async () => {
  serve();
  await expect(loadPower(NOW)).rejects.toThrow();
});
