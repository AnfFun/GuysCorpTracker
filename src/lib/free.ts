import { kyivAt, kyivMinutes } from './dates';
import { STEP, during, type Times } from './schedule';
import type { Booking } from './types';

const MIN = 60000;
const ms = Date.parse;
const iso = (t: number) => new Date(t).toISOString();
/** How long it is, in minutes. */
export const minutes = (t: Times): number => (ms(t.ends_at) - ms(t.starts_at)) / MIN;

/** The next half hour, or this one when it starts right now. */
export const soon = (now: number): string => iso(Math.ceil(now / (STEP * MIN)) * STEP * MIN);

/** What is left of `range` outside `taken`, soonest first, in pieces of at least `min` minutes. */
export const gaps = (range: Times, taken: Times[], min = STEP): Times[] => {
  const out: Times[] = [], step = STEP * MIN;
  let from = ms(range.starts_at);
  const add = (to: number) => {
    const a = Math.ceil(from / step) * step, z = Math.floor(to / step) * step;
    if (z - a >= min * MIN) out.push({ starts_at: iso(a), ends_at: iso(z) });
  };
  for (const t of during(taken, range).sort((a, b) => ms(a.starts_at) - ms(b.starts_at))) {
    add(ms(t.starts_at));
    from = Math.max(from, ms(t.ends_at));
  }
  add(ms(range.ends_at));
  return out;
};

/** The parts of `times` that lie within `t`: how much of a booking a power cut takes. */
export const clip = (times: Times[], t: Times): Times[] => during(times, t).map((x) => ({
  starts_at: iso(Math.max(ms(x.starts_at), ms(t.starts_at))), ends_at: iso(Math.min(ms(x.ends_at), ms(t.ends_at))),
}));

/** Hours of the day: from `from` minutes after midnight, `len` minutes long. */
export interface Hours {
  from: number;
  len: number;
}

/** The hours a partner books: those of the booking they made last, or 18:00–20:00 to begin with. */
export const usual = (bookings: Booking[], profileId: string | undefined): Hours => {
  const made = (b: Booking) => ms(b.created_at ?? b.starts_at);
  const last = bookings.filter((b) => b.profile_id === profileId).sort((a, b) => made(b) - made(a))[0];
  return last ? { from: kyivMinutes(last.starts_at), len: minutes(last) } : { from: 18 * 60, len: 120 };
};

/** What the form opens on for a day free in `windows`: the usual hours when they are free there, otherwise the first
 *  window, six hours of it at most. */
export const slotIn = (date: string, windows: Times[], taken: Times[], habit: Hours): Hours & { date: string } => {
  const u = { starts_at: kyivAt(date, habit.from), ends_at: kyivAt(date, habit.from + habit.len) };
  const free = !during(taken, u).length && windows.some((w) => ms(w.starts_at) <= ms(u.starts_at) && ms(u.starts_at) < ms(w.ends_at));
  if (free || !windows[0]) return { date, ...habit };
  return { date, from: kyivMinutes(windows[0].starts_at), len: Math.min(6 * 60, minutes(windows[0])) };
};
