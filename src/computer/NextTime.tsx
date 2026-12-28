import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { usePower } from '../data/PowerProvider';
import type { Power } from '../data/power';
import { kyivAt, kyivDateOf, kyivToday } from '../lib/dates';
import { clip } from '../lib/free';
import { nameOf } from '../lib/people';
import { DAY, dayLabel, moment, nextOf, pcNow, span, wait } from '../lib/schedule';
import type { Booking, Profile } from '../lib/types';
import { useNow } from './useNow';

/** The computer now in two parts: "Free now" / "until 18:00, then Vlad", or "Free, but no power" / "until 18:30". */
export function pcWords(bookings: Booking[], profiles: Profile[], meId: string | undefined, now: number, power: Power | null): [string, string] {
  const { busy, until, next } = pcNow(bookings, now);
  const who = (b: Booking) => (b.profile_id === meId ? 'you' : nameOf(profiles, b.profile_id));
  const cut = power?.cuts.find((c) => Date.parse(c.ends_at) > now);
  if (cut && Date.parse(cut.starts_at) <= now) {
    // The next day isn't published yet, so nobody knows if the cut stops at midnight.
    const open = cut.ends_at === kyivAt(power!.days.at(-1)!, DAY);
    const has = busy && (busy.profile_id === meId ? 'You have it' : `${who(busy)} has it`);
    return [`${has || 'Free'}, but no power`, open ? 'until midnight at least' : `until ${moment(cut.ends_at, now)}`];
  }
  const state = !busy ? 'Free now' : busy.profile_id === meId ? "You're on it" : `${who(busy)} is on it`;
  if (cut && (!until || Date.parse(cut.starts_at) < Date.parse(until))) return [state, `until ${moment(cut.starts_at, now)}, then no power`];
  if (!busy) return [state, until && next ? `until ${moment(until, now)}, then ${who(next)}` : 'nothing booked ahead'];
  return [state, `until ${moment(until!, now)}, then ${next ? who(next) : 'free'}`];
}

/** Your next time on the shared computer, or the one running now, and whether the computer is free. */
export function NextTime() {
  const { data } = useData();
  const { me } = useAuth();
  const now = useNow();
  const { power } = usePower();
  if (!me) return null;
  const mine = nextOf(data.bookings, me.id, now);
  const dark = mine ? clip(power?.cuts ?? [], mine).filter((c) => Date.parse(c.ends_at) > now) : [];
  const running = mine && Date.parse(mine.starts_at) <= now;
  return (
    <div className="inv nxt" data-testid="next-time">
      <p>Your computer time<small>{pcWords(data.bookings, data.profiles, me.id, now, power).join(' ')}</small></p>
      {mine ? (
        <Link to="/computer">
          <b>{running ? `Now, until ${moment(mine.ends_at, now)}` : `${dayLabel(kyivDateOf(mine.starts_at), kyivToday(new Date(now)))}, ${span(mine)}`}</b>
          {!running && <small>{wait(Date.parse(mine.starts_at) - now)}</small>}
          {dark.length > 0 && <small className="warn">No power {dark.map(span).join(', ')}</small>}
        </Link>
      ) : (
        <span className="none">Nothing booked<Link className="lnk" to="/computer">Book</Link></span>
      )}
    </div>
  );
}
