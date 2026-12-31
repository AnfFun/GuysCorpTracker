import { beforeEach, expect, test, vi } from 'vitest';
import { dollarRate } from './rates';

const fetcher = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
beforeEach(() => vi.stubGlobal('fetch', fetcher.mockReset()));

test('the rate of a day comes with the day it was set on: banks rest at weekends', async () => {
  fetcher.mockResolvedValue(json({ base: 'USD', date: '2026-12-24', rates: { EUR: 0.93502 } }));
  expect(await dollarRate('2026-12-27')).toEqual({ perDollar: 0.93502, date: '2026-12-24' });
  expect(fetcher.mock.calls[0][0]).toBe('https://api.frankfurter.dev/v1/2026-12-27?base=USD&symbols=EUR');
});

test('a day is asked for once, and again after a failure', async () => {
  fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockImplementation(async () => json({ date: '2026-12-29', rates: { EUR: 0.94 } }));
  await expect(dollarRate('2026-12-29')).rejects.toThrow();
  await dollarRate('2026-12-29');
  await dollarRate('2026-12-29');
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test('an answer without a sensible rate is no rate', async () => {
  for (const bad of [json({ rates: {} }), json({ date: '2026-12-28', rates: { EUR: 0 } }), json({ date: '2026-12-28', rates: { EUR: '0.94' } }), json({}, 500)]) {
    fetcher.mockResolvedValueOnce(bad);
    await expect(dollarRate('2026-12-28')).rejects.toThrow("Couldn't load the exchange rate.");
  }
});
