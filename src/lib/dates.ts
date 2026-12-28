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

const kyivParts = (t: Date) => Object.fromEntries(kyivClock.formatToParts(t).map((x) => [x.type, x.value]));

/** Kyiv's offset from UTC, in ms, at instant `t` (+2h in winter, +3h in summer). */
const kyivOffset = (t: number): number => {
  const p = kyivParts(new Date(t));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
};

/** The ISO timestamp of a Kyiv wall-clock time: `seconds` after midnight of `date`, a Kyiv calendar day. */
const fromWall = (date: string, seconds: number): string => {
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d, 0, 0, seconds);
  // The offset depends on the target day (summer time), so measure it there, twice to settle across a change.
  const first = wall - kyivOffset(wall);
  return new Date(wall - kyivOffset(first)).toISOString();
};

/** An ISO timestamp for `date` (a Kyiv calendar day) at the current Kyiv wall-clock time. */
export const kyivMoment = (date: string, now: Date = new Date()): string => {
  const p = kyivParts(now);
  return fromWall(date, +p.hour * 3600 + +p.minute * 60 + +p.second);
};

/** An ISO timestamp `minutes` after midnight of `date` on Kyiv's wall clock; 24 h and more run into the next day. */
export const kyivAt = (date: string, minutes: number): string => fromWall(date, minutes * 60);

/** Minutes since Kyiv midnight of an ISO timestamp. */
export const kyivMinutes = (iso: string): number => {
  const p = kyivParts(new Date(iso));
  return +p.hour * 60 + +p.minute;
};

/** The Monday of the week `date` is in. */
export const weekStart = (date: string): string => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** HH:MM of an ISO timestamp in Kyiv. */
export const kyivTimeOf = (iso: string): string => {
  const p = kyivParts(new Date(iso));
  return `${p.hour}:${p.minute}`;
};
