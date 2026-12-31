import type { ActionCtx } from '../data/actions';
import { addBookings, deleteBookings, deleteRow, restoreRow, saveBooking } from '../data/api';
import { kyivAt, kyivToday } from '../lib/dates';
import { DAY, STEP, clash, dayLabel, moment, takenBy, type Times } from '../lib/schedule';
import type { Booking, Profile } from '../lib/types';

/** Hours to book on one or more days: `from` minutes after midnight, `len` minutes long, possibly into the next day. */
export interface BookingDraft {
  dates: string[];
  from: number;
  len: number;
}

const PASSED = 'This time has already passed.';
const pad = (n: number) => String(n).padStart(2, '0');
/** Minutes after midnight as HH:MM; the end of the day and later are the next day's hours. */
export const clock = (min: number) => `${pad(Math.floor((min % DAY) / 60))}:${pad(min % 60)}`;

export const rowsOf = (d: BookingDraft): Times[] => d.dates.map((x) => ({ starts_at: kyivAt(x, d.from), ends_at: kyivAt(x, d.from + d.len) }));

/** When the half hour that is running began: it can still be booked. */
export const running = (now: number): number => Math.floor(now / (STEP * 60000)) * STEP * 60000;

/** Why these hours can't be had, day by day. `booking` is the one being moved. */
export const bookingProblems = (
  d: BookingDraft, booking: Booking | null, { bookings, profiles, meId, now }: { bookings: Booking[]; profiles: Profile[]; meId?: string; now: number },
): { date: string; text: string }[] =>
  rowsOf(d).flatMap((row, i) => {
    const hit = clash(bookings, row.starts_at, row.ends_at, booking?.id);
    const text = hit ? takenBy(hit, profiles, meId) : !booking && Date.parse(row.starts_at) < running(now) ? PASSED : '';
    return text ? [{ date: d.dates[i], text }] : [];
  });

/** Books the hours on every day, or moves `booking` to them. */
export async function storeBooking(d: BookingDraft, booking: Booking | null, { reload, show }: ActionCtx): Promise<Booking[]> {
  const rows = rowsOf(d), hours = `${clock(d.from)}–${clock(d.from + d.len)}`, when = `${dayLabel(d.dates[0], kyivToday())}, ${hours}`;
  if (Date.parse(rows[0].ends_at) <= Date.now()) throw new Error(PASSED);
  if (booking) {
    const moved = await saveBooking({ id: booking.id, ...rows[0] });
    await reload();
    show(`Moved to ${when}`);
    return [moved];
  }
  const saved = await addBookings(rows);
  await reload();
  show(rows.length > 1 ? `Booked ${rows.length} days, ${hours}` : `Booked: ${when}`, async () => {
    await deleteBookings(saved.map((b) => b.id));
    await reload();
  });
  return saved;
}

export async function removeBooking(booking: Booking, { reload, show }: ActionCtx): Promise<void> {
  const gone = await deleteRow('pc_bookings', booking.id);
  await reload();
  show(`Booking deleted: ${moment(booking.starts_at, Date.now())}`, async () => {
    await restoreRow('pc_bookings', gone);
    await reload();
  });
}
