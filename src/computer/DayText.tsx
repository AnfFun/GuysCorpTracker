import type { CSSProperties } from 'react';
import { DAY, dayBlocks, span, spanOn, type Times } from '../lib/schedule';
import { kyivAt } from '../lib/dates';
import { clip, minutes } from '../lib/free';
import type { Booking } from '../lib/types';
import { Icon } from '../ui/Icon';

interface Props {
  date: string;
  name: string;
  past: boolean;
  now: number;
  bookings: Booking[];
  cuts: Times[];
  /** The time still free that day, power cuts left out. */
  free: Times[];
  /** What is known of the power that day when there are no cuts; empty for days nobody expects a schedule for. */
  power: string;
  mine: (b: Booking) => boolean;
  who: (b: Booking) => string;
  ink: (b: Booking) => string;
  onEdit: (b: Booking) => void;
  onBook: (w: Times) => void;
}

/** A day of the week in words, under its line: who has the computer, when there is no power, and the time left to book. */
export function DayText({ date, name, past, now, bookings, cuts, free, power, mine, who, ink, onEdit, onBook }: Props) {
  const day = { starts_at: kyivAt(date, 0), ends_at: kyivAt(date, DAY) };
  const ahead = (t: Times) => Date.parse(t.ends_at) > now;
  const blocks = dayBlocks(bookings, date), all = dayBlocks(cuts, date), off = all.filter(({ b }) => ahead(b));
  // Under an hour is hardly worth a trip to the computer: named only when the day has nothing longer.
  const long = free.filter((w) => minutes(w) >= 60), open = long.length ? long : free;
  return (
    <div className="pclist">
      {blocks.map(({ b }) => {
        const dark = clip(clip(cuts, b), day).filter(ahead).map(span).join(', ');
        const body = <><i style={{ ['--c']: ink(b) } as CSSProperties} /><span>{`${who(b)} ${spanOn(b, date)}`}{dark && <>{' '}<em>{`no power ${dark}`}</em></>}</span></>;
        return mine(b) && !past
          ? <button key={b.id} type="button" onClick={() => onEdit(b)}>{body}<Icon name="edit" size={14} /></button>
          : <span key={b.id}>{body}</span>;
      })}
      {off.length > 0 && <span className="cut"><Icon name="bolt" size={16} />{`No power ${off.map(({ b }) => spanOn(b, date)).join(', ')}`}</span>}
      {open.length > 0 && (
        <span className="free">
          {minutes(open[0]) < minutes(day) && 'Free'}
          {open.map((w) => {
            const text = minutes(w) === minutes(day) ? 'Free all day' : span(w);
            return <button key={w.starts_at} type="button" aria-label={`${text.startsWith('Free') ? text : `Free ${text}`}, book ${name}`} onClick={() => onBook(w)}>{text}</button>;
          })}
        </span>
      )}
      {!free.length && (!past || !blocks.length) && <span className="mut">{past ? 'Nothing booked' : 'No free time left'}</span>}
      {!off.length && power && <span className="mut">{all.length ? 'No more power cuts' : power}</span>}
    </div>
  );
}
