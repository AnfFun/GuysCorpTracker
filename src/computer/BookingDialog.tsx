import { useId, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { undoing } from '../data/actions';
import { useData } from '../data/DataProvider';
import { usePower } from '../data/PowerProvider';
import { addDays, kyivAt, kyivDateOf, kyivMinutes, kyivTimeOf, kyivToday, weekStart } from '../lib/dates';
import { dm } from '../lib/format';
import { clip, gaps, minutes, soon, type Hours } from '../lib/free';
import { nameOf } from '../lib/people';
import { DAY, STEP, dayBlocks, dayLabel, hm, moment, span, weekday, type Times } from '../lib/schedule';
import type { Booking } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { Dropdown } from '../ui/Dropdown';
import { bookingProblems, clock, removeBooking, rowsOf, running, storeBooking, type BookingDraft } from './bookingActions';

/** What the form opens on: your booking to change (on the hours it is to move to, if given), or hours to book on a day
 *  or on several of one week. */
export type Draft = { booking: Booking; to?: BookingDraft } | (Hours & { date: string; dates?: string[] });

type OnSaved = (saved: Booking[]) => void;

/** onUndone: Undo was pressed in the toast that follows. */
interface Props { onClose: () => void; onSaved?: OnSaved; onUndone?: () => void }

export function BookingDialog({ draft, ...rest }: Props & { draft: Draft | null }) {
  return <Dialog open={!!draft} onClose={rest.onClose}>{draft && <BookingForm draft={draft} {...rest} />}</Dialog>;
}

const opensOn = (draft: Draft): BookingDraft => {
  if (!('booking' in draft)) return { dates: draft.dates ?? [draft.date], from: draft.from, len: draft.len };
  const { booking: b, to } = draft;
  return to ?? { dates: [kyivDateOf(b.starts_at)], from: kyivMinutes(b.starts_at), len: minutes(b) };
};

function BookingForm({ draft, onClose, onSaved, onUndone }: Props & { draft: Draft }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const { power } = usePower();
  const daysId = useId();
  const booking = 'booking' in draft ? draft.booking : null;
  // New hours can go on several days at once; a booking being changed has one.
  const [start] = useState(() => opensOn(draft));
  const [dates, setDates] = useState(start.dates);
  const [from, setFrom] = useState(start.from);
  const [len, setLen] = useState(start.len);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const now = Date.now(), today = kyivToday();
  const others = data.bookings.filter((b) => b.id !== booking?.id);
  const cuts = (power?.cuts ?? []).filter((c) => Date.parse(c.ends_at) > now);
  const rowOn = (d: string): Times => rowsOf({ dates: [d], from, len })[0];

  /** Why these hours can't be had on a day, if they can't. */
  const problem = (d: string): string =>
    bookingProblems({ dates: [d], from, len }, booking, { bookings: others, profiles: data.profiles, meId: me?.id, now })[0]?.text ?? '';
  const dayName = (d: string) => `${weekday(d)} ${dm(d)}`;
  const many = dates.length > 1;
  const problems = dates.flatMap((d) => (problem(d) ? [`${many ? `${dayName(d)}: ` : ''}${problem(d)}`] : [])).join(' ');
  const dark = dates.flatMap((d) => clip(cuts, rowOn(d))).map((c) => `${many ? `${dayName(kyivDateOf(c.starts_at))} ` : ''}${span(c)}`).join(', ');

  // The nearest time that is free, as long as this one or at least an hour, before the end of next week.
  const ahead = { starts_at: [kyivAt(dates[0], from), soon(now)].sort()[1], ends_at: kyivAt(addDays(weekStart(today), 14), 0) };
  const room = problems && !many ? gaps(ahead, [...others, ...cuts], len)[0] ?? gaps(ahead, [...others, ...cuts], 60)[0] : undefined;
  const next = room && { starts_at: room.starts_at, ends_at: new Date(Date.parse(room.starts_at) + Math.min(len, minutes(room)) * 60000).toISOString() };

  const change = (fn: () => void) => { setErr(''); fn(); };
  const take = (t: Times) => change(() => {
    setDates([kyivDateOf(t.starts_at)]);
    setFrom(kyivMinutes(t.starts_at));
    setLen(minutes(t));
  });
  const toggle = (d: string) => change(() => {
    if (!dates.includes(d)) setDates([...dates, d].sort());
    else if (many) setDates(dates.filter((x) => x !== d));
  });

  // A new booking: the days of its week still ahead. One being changed: to the end of next week, and its own day even when that has passed.
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(dates[0]), i)).filter((d) => d >= today);
  const days: string[] = [];
  for (let d = dates[0] < today ? dates[0] : today; d < addDays(weekStart(today), 14); d = addDays(d, 1)) days.push(d);

  // Who or what is in the way of a half hour, on any of the days chosen.
  const marks = dates.map((d) => ({ taken: dayBlocks(others, d), cuts: dayBlocks(cuts, d) }));
  const mark = (m: number) => {
    const on = (k: { from: number; to: number }) => k.from < m + STEP && k.to > m;
    const hit = marks.flatMap((x) => x.taken).find(on);
    if (hit) return ` · ${hit.b.profile_id === me?.id ? 'you' : nameOf(data.profiles, hit.b.profile_id)}`;
    return marks.some((x) => x.cuts.some(on)) ? ' · no power' : '';
  };
  const first = dates[0] === today ? kyivMinutes(new Date(running(now)).toISOString()) : 0;
  const starts = Array.from({ length: DAY / STEP }, (_, i) => i * STEP).filter((m) => m >= first || m === from);

  async function run(what: () => Promise<void>) {
    setBusy(true);
    try {
      await what();
      onClose();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
      // Someone may have booked while the form was open: bring their booking in, so the form can name it.
      void reload();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || problems) return;
    void run(async () => {
      const saved = await storeBooking({ dates, from, len }, booking, { reload, show: undoing(toast.show, onUndone) });
      onSaved?.(saved);
    });
  }

  const remove = () => void run(() => removeBooking(booking!, { reload, show: toast.show }));

  return (
    <form className="dlg" onSubmit={submit} noValidate>
      <h2>{booking ? 'Your booking' : 'Book the computer'}</h2>
      {booking ? (
        <Dropdown label="Day" value={dates[0]} options={days.map((d) => ({ value: d, label: dayLabel(d, today) }))} onChange={(d) => change(() => setDates([d]))} />
      ) : (
        <div className="dd">
          <span className="ddl" id={daysId}>Days, one or more</span>
          <div className="chips pcdays" role="group" aria-labelledby={daysId}>
            {week.map((d) => (
              <button
                key={d} type="button" aria-pressed={dates.includes(d)} aria-label={`${dayName(d)}${problem(d) ? ', not free' : ''}`}
                className={problem(d) ? 'taken' : undefined} onClick={() => toggle(d)}
              >{`${weekday(d)} ${+d.slice(8)}`}</button>
            ))}
          </div>
        </div>
      )}
      <div className="g2">
        <Dropdown label="From" value={String(from)} options={starts.map((m) => ({ value: String(m), label: `${clock(m)}${mark(m)}` }))} onChange={(v) => change(() => setFrom(+v))} />
        <Dropdown
          label="To" value={String(len)} onChange={(v) => change(() => setLen(+v))}
          options={Array.from({ length: DAY / STEP }, (_, i) => (i + 1) * STEP).map((l) => ({
            value: String(l), label: `${clock(from + l)}${from + l > DAY ? ' next day' : ''} · ${hm(l)}`,
          }))}
        />
      </div>
      {dark && <p className="hint warn">{`There is a power cut in this time: ${dark}.`}</p>}
      <p className="err" role="alert">{problems || err}</p>
      {next && <button className="lnk" type="button" onClick={() => take(next)}>{`Next free: ${moment(next.starts_at, now)}–${kyivTimeOf(next.ends_at)}`}</button>}
      <div className="acts">
        <button className="btn pri" type="submit" disabled={busy}>{booking ? 'Save' : many ? `Book ${dates.length} days` : 'Book'}</button>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
        {booking && <button className="lnk del" type="button" disabled={busy} onClick={remove}>Delete</button>}
      </div>
    </form>
  );
}
