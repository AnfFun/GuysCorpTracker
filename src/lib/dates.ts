const kyivDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Kyiv',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar date in Kyiv, as YYYY-MM-DD. */
export const kyivToday = (now: Date = new Date()): string => kyivDay.format(now);

/** The Kyiv calendar date of an ISO timestamp. */
export const kyivDateOf = (iso: string): string => kyivDay.format(new Date(iso));

export const addDays = (date: string, n: number): string => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};
