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

const kyivClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** An ISO timestamp for `date` (a Kyiv calendar day) at the current Kyiv wall-clock time. */
export const kyivMoment = (date: string, now: Date = new Date()): string => {
  const p = Object.fromEntries(kyivClock.formatToParts(now).map((x) => [x.type, x.value]));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const offset = wall - Math.floor(now.getTime() / 1000) * 1000;
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, +p.hour, +p.minute, +p.second) - offset).toISOString();
};

/** HH:MM of an ISO timestamp in Kyiv. */
export const kyivTimeOf = (iso: string): string => {
  const p = Object.fromEntries(kyivClock.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
};
