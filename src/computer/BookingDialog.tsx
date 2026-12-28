import { useId, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { addBookings, deleteBookings, deleteRow, restoreRow, saveBooking } from '../data/api';
import { useData } from '../data/DataProvider';
import { usePower } from '../data/PowerProvider';
import { addDays, kyivAt, kyivDateOf, kyivMinutes, kyivTimeOf, kyivToday, weekStart } from '../lib/dates';
import { dm } from '../lib/format';
import { clip, gaps, minutes, soon, type Hours } from '../lib/free';
import { nameOf } from '../lib/people';
import { DAY, STEP, clash, dayBlocks, dayLabel, hm, moment, span, takenBy, weekday, type Times } from '../lib/schedule';
import type { Booking } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { Dropdown } from '../ui/Dropdown';

/** What the form opens on: your booking to change, or hours of a day to book. */
export type Draft = { booking: Booking } | (Hours & { date: string });

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (min: number) => `${pad(Math.floor((min % DAY) / 60))}:${pad(min % 60)}`;

export function BookingDialog({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  return <Dialog open={!!draft} onClose={onClose}>{draft && <BookingForm draft={draft} onClose={onClose} />}</Dialog>;
}

function BookingForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const { power } = usePower();
  const daysId = useId();
  const booking = 'booking' in draft ? draft.booking : null;
  // New hours can go on several days at once; a booking being changed has one.
  const [dates, setDates] = useState([booking ? kyivDateOf(booking.starts_at) : (draft as Hours & { date: string }).date]);
  const [from, setFrom] = useState(booking ? kyivMinutes(booking.starts_at) : (draft as Hours).from);
  const [len, setLen] = useState(booking ? minutes(booking) : (draft as Hours).len);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const now = Date.now(), today = kyivToday();
  const others = data.bookings.filter((b) => b.id !== booking?.id);
  const cuts = (power?.cuts ?? []).filter((c) => Date.parse(c.ends_at) > now);
  const rowOn = (d: string): Times => ({ starts_at: kyivAt(d, from), ends_at: kyivAt(d, from + len) });
  // The half hour that is running can still be booked.
  const running = Math.floor(now / (STEP * 60000)) * STEP * 60000;

  /** Why these hours can't be had on a day, if they can't. */
  const problem = (d: string): string => {
    const row = rowOn(d), hit = clash(others, row.starts_at, row.ends_at);
    if (hit) return takenBy(hit, data.profiles, me?.id);
    return !booking && Date.parse(row.starts_at) < running ? 'This time has already passed.' : '';
  };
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
  const first = dates[0] === today ? kyivMinutes(new Date(running).toISOString()) : 0;
  const starts = Array.from({ length: DAY / STEP }, (_, i) => i * STEP).filter((m) => m >= first || m === from);

  async function run(what: () => Promise<void>) {
    setBusy(true);
    try {
      await what();
      await reload();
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
    const rows = dates.map(rowOn), hours = `${clock(from)}–${clock(from + len)}`, when = `${dayLabel(dates[0], today)}, ${hours}`;
    if (Date.parse(rows[0].ends_at) <= Date.now()) return setErr('This time has already passed.');
    void run(async () => {
      if (booking) {
        await saveBooking({ id: booking.id, ...rows[0] });
        return toast.show(`Moved to ${when}`);
      }
      const saved = await addBookings(rows);
      toast.show(many ? `Booked ${dates.length} days, ${hours}` : `Booked: ${when}`, async () => {
        await deleteBookings(saved.map((b) => b.id));
        await reload();
      });
    });
  }

  const remove = () => void run(async () => {
    const gone = await deleteRow('pc_bookings', booking!.id);
    toast.show(`Booking deleted: ${moment(booking!.starts_at, Date.now())}`, async () => {
      await restoreRow('pc_bookings', gone);
      await reload();
    });
  });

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
