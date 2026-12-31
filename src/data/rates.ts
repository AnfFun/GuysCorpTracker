/** What a dollar is worth in euros, and the day the European Central Bank set it on. */
export interface Rate {
  perDollar: number;
  date: string;
}

const known = new Map<string, Rate>();

/** The rate of a day, or of the last working day before it. From frankfurter.dev, an open source of the ECB's rates. */
export async function dollarRate(day: string): Promise<Rate> {
  const had = known.get(day);
  if (had) return had;
  const r = await fetch(`https://api.frankfurter.dev/v1/${day}?base=USD&symbols=EUR`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
  const j = r.ok ? ((await r.json()) as { date?: unknown; rates?: { EUR?: unknown } }) : {}, perDollar = j.rates?.EUR;
  if (typeof perDollar !== 'number' || !(perDollar > 0) || typeof j.date !== 'string') throw new Error("Couldn't load the exchange rate.");
  const rate = { perDollar, date: j.date };
  known.set(day, rate);
  return rate;
}
