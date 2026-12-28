import { addDays, kyivAt, kyivDateOf, kyivMinutes, kyivTimeOf } from './dates';
import { dm } from './format';
import { nameOf } from './people';
import type { Booking, Profile } from './types';

export const DAY = 24 * 60;
/** Bookings start and end on the half hour, in minutes. */
export const STEP = 30;

export type Times = Pick<Booking, 'starts_at' | 'ends_at'>;

const start = (b: Times) => Date.parse(b.starts_at);
const end = (b: Times) => Date.parse(b.ends_at);

/** The part of a booking (or of a power cut) that lies on one day, in minutes from midnight. */
export interface Block<T extends Times = Booking> {
  b: T;
  from: number;
  to: number;
}

/** What is booked on a Kyiv day, soonest first. A booking past midnight gives a block on both days. */
export const dayBlocks = <T extends Times>(bookings: T[], date: string): Block<T>[] => {
  const a = Date.parse(kyivAt(date, 0)), z = Date.parse(kyivAt(date, DAY));
  return bookings
    .filter((b) => start(b) < z && end(b) > a)
    .sort((x, y) => start(x) - start(y))
    .map((b) => ({ b, from: start(b) <= a ? 0 : kyivMinutes(b.starts_at), to: end(b) >= z ? DAY : kyivMinutes(b.ends_at) }));
};

/** Those of `times` that share time with `t`. */
export const during = <T extends Times>(times: T[], t: Times): T[] => times.filter((x) => start(x) < end(t) && end(x) > start(t));

/** The booking that shares time with [startIso, endIso), if any. `exceptId` is the booking being moved. */
export const clash = (bookings: Booking[], startIso: string, endIso: string, exceptId?: string): Booking | undefined =>
  during(bookings, { starts_at: startIso, ends_at: endIso }).find((b) => b.id !== exceptId);

/** Whose time it is, for a booking that `clash` found: "Vlad has it 18:00–22:00." */
export const takenBy = (hit: Booking, profiles: Profile[], meId: string | undefined): string =>
  `${hit.profile_id === meId ? 'You already have' : `${nameOf(profiles, hit.profile_id)} has`} it ${span(hit)}.`;

/** A booking moved by `min` minutes on Kyiv's wall clock, as long as it was. */
export const shift = (b: Booking, min: number): Times => {
  const starts_at = kyivAt(kyivDateOf(b.starts_at), kyivMinutes(b.starts_at) + min);
  return { starts_at, ends_at: new Date(Date.parse(starts_at) + end(b) - start(b)).toISOString() };
};

/** The computer right now. Busy: who has it, until when (their bookings in a row count as one) and who starts right
 *  after. Free: until when, and whose booking that is; nulls when nothing is booked ahead. */
export const pcNow = (bookings: Booking[], now: number): { busy: Booking | null; until: string | null; next: Booking | null } => {
  const ahead = bookings.filter((b) => end(b) > now).sort((x, y) => start(x) - start(y));
  const first = ahead[0];
  if (!first) return { busy: null, until: null, next: null };
  if (start(first) > now) return { busy: null, until: first.starts_at, next: first };
  let i = 0;
  while (ahead[i + 1]?.profile_id === first.profile_id && start(ahead[i + 1]) === end(ahead[i])) i++;
  const then = ahead[i + 1];
  return { busy: first, until: ahead[i].ends_at, next: then && start(then) === end(ahead[i]) ? then : null };
};

/** A partner's booking that is running or comes next. */
export const nextOf = (bookings: Booking[], profileId: string, now: number): Booking | undefined =>
  bookings.filter((b) => b.profile_id === profileId && end(b) > now).sort((x, y) => start(x) - start(y))[0];

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekday = (date: string): string => WD[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** "Today", "Tomorrow" or "Fri 1 Jan". */
export const dayLabel = (date: string, today: string): string =>
  date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : `${weekday(date)} ${dm(date)}`;

/** "18:00–22:00". */
export const span = (b: Times): string => `${kyivTimeOf(b.starts_at)}–${kyivTimeOf(b.ends_at)}`;

/** Times seen from a day they lie on: "20:00–02:00", and on the day after "until 02:00". */
export const spanOn = (b: Times, date: string): string => (start(b) < Date.parse(kyivAt(date, 0)) ? `until ${kyivTimeOf(b.ends_at)}` : span(b));

/** A moment as seen from `now`: "22:00" today, "tomorrow 02:00", "Fri 1 Jan 18:00". */
export const moment = (iso: string, now: number): string => {
  const day = dayLabel(kyivDateOf(iso), kyivDateOf(new Date(now).toISOString()));
  return day === 'Today' ? kyivTimeOf(iso) : `${day === 'Tomorrow' ? 'tomorrow' : day} ${kyivTimeOf(iso)}`;
};

/** A length of time: "30 min", "3 h 20 min", "24 h". */
export const hm = (min: number): string => {
  const h = Math.floor(min / 60), m = min % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
};

/** How soon something is, within a day: "in 3 h 20 min". Further off the date says it better, so it is empty. */
export const wait = (ms: number): string => (ms < DAY * 60000 ? `in ${hm(Math.max(1, Math.round(ms / 60000)))}` : '');
