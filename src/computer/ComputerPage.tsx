import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { addBookings, deleteBookings, saveBooking } from '../data/api';
import { useData } from '../data/DataProvider';
import { usePower } from '../data/PowerProvider';
import { POWER_PAGE } from '../data/power';
import { inkOn } from '../lib/color';
import { addDays, kyivAt, kyivDateOf, kyivMinutes, kyivToday, weekStart } from '../lib/dates';
import { dm, plural } from '../lib/format';
import { clip, gaps, minutes, slotIn, soon, usual } from '../lib/free';
import { nameOf } from '../lib/people';
import { DAY, STEP, clash, dayBlocks, dayLabel, moment, nextOf, shift, span, takenBy, wait, weekday, type Block, type Times } from '../lib/schedule';
import type { Booking, Slug } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { BookingDialog, type Draft } from './BookingDialog';
import { DayText } from './DayText';
import { pcWords } from './NextTime';
import { useDrag } from './useDrag';
import { useNow } from './useNow';

// Your own time is red, as everything of yours on the site; the others each keep a calm line ink.
const MINE = '#c4333e';
const INK: Record<Slug, string> = { vlad: '#cfc7bd', max: '#6f93a6', bogdan: '#9aa36d' };
const pct = (min: number) => `${(min / DAY) * 100}%`;
/** The hours written over the line of each day; the grid of `.pctrack` has the same step. */
const HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

/** The week of the shared computer: who has it when. A day is a line of 24 hours with the bookings on it. */
export function ComputerPage() {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const now = useNow();
  const { power, failed } = usePower();
  const [week, setWeek] = useState<0 | 1>(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [copying, setCopying] = useState(false);
  // Dropped at a new time and on its way to the database: shown there already.
  const [moved, setMoved] = useState<Booking | null>(null);
  const bookings = moved ? data.bookings.map((b) => (b.id === moved.id ? moved : b)) : data.bookings;
  const today = kyivToday(new Date(now));
  const nowMin = kyivMinutes(new Date(now).toISOString());
  const monday = addDays(weekStart(today), week * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  // The others book from their own screens: look for changes every minute while the page is in view.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') void reload(); }, 60000);
    return () => clearInterval(t);
  }, [reload]);

  const mine = (b: Booking) => b.profile_id === me?.id;
  const ink = (b: Booking) => (mine(b) ? MINE : INK[data.profiles.find((p) => p.id === b.profile_id)?.slug ?? 'vlad']);
  const who = (b: Booking) => (mine(b) ? 'You' : nameOf(data.profiles, b.profile_id));

  const cuts = power?.cuts ?? [];
  const taken: Times[] = [...bookings, ...cuts];
  const habit = usual(bookings, me?.id);
  /** The time still free on a day, with power as far as that is known. */
  const freeOn = (d: string) => (d < today ? [] : gaps({ starts_at: d === today ? soon(now) : kyivAt(d, 0), ends_at: kyivAt(d, DAY) }, taken));
  const openDay = (d: string) => setDraft(slotIn(d, freeOn(d), taken, habit));

  // This week: the first free time from now on, an hour of it at least. Next week: the first day you have nothing on yet.
  const book = () => {
    if (week) return openDay(days.find((d) => freeOn(d).length && !bookings.some((b) => mine(b) && kyivDateOf(b.starts_at) === d)) ?? monday);
    const w = gaps({ starts_at: soon(now), ends_at: kyivAt(addDays(weekStart(today), 14), 0) }, taken, 60)[0];
    setDraft(w ? { date: kyivDateOf(w.starts_at), from: kyivMinutes(w.starts_at), len: Math.min(habit.len, minutes(w)) } : { date: today, ...habit });
  };

  // An empty next week can start as a copy of this one.
  const from = weekStart(today), to = addDays(from, 7);
  const own = bookings.filter((b) => mine(b) && kyivDateOf(b.starts_at) >= from);
  const copied = own.some((b) => kyivDateOf(b.starts_at) >= to) ? [] : own.map((b) => shift(b, 7 * DAY));
  const copyWeek = async () => {
    const hit = (t: Times) => clash(bookings, t.starts_at, t.ends_at);
    const ok = copied.filter((t) => !hit(t)), lost = copied.filter(hit).map(when).join('; ');
    if (!ok.length) return toast.show(`Taken by others: ${lost}`);
    setCopying(true);
    try {
      const saved = await addBookings(ok);
      toast.show(`Copied ${ok.length} ${plural(ok.length, ['booking', 'bookings'])}${lost && `. Taken by others: ${lost}`}`, async () => {
        await deleteBookings(saved.map((b) => b.id));
        await reload();
      });
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
    await reload();
    setCopying(false);
  };

  /** Why a booking of yours can't move there, if it can't. */
  const refusal = (b: Booking, to: Times) => {
    const hit = clash(bookings, to.starts_at, to.ends_at, b.id);
    return hit ? takenBy(hit, data.profiles, me?.id) : Date.parse(to.ends_at) <= Date.now() ? 'This time has already passed.' : '';
  };
  const when = (t: Times) => `${dayLabel(kyivDateOf(t.starts_at), today)}, ${span(t)}`;
  const dark = (t: Times) => clip(cuts, t).filter((c) => Date.parse(c.ends_at) > now).map(span).join(', ');
  /** The same with the power cuts that fall on it. */
  const whenDark = (t: Times) => `${when(t)}${dark(t) && `, no power ${dark(t)}`}`;
  const { list, drag, press, dragged } = useDrag(days, (b, to) => {
    const why = refusal(b, to);
    if (why) return toast.show(why);
    setMoved({ ...b, ...to });
    void (async () => {
      try {
        await saveBooking({ id: b.id, ...to });
        toast.show(`Moved to ${whenDark(to)}`, async () => {
          await saveBooking({ id: b.id, starts_at: b.starts_at, ends_at: b.ends_at });
          await reload();
        });
      } catch (x) {
        toast.show(x instanceof Error ? x.message : String(x));
      }
      await reload();
      setMoved(null);
    })();
  });
  const no = drag ? refusal(drag.b, drag.to) : '';

  const minuteAt = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(DAY - 1, Math.max(0, ((e.clientX - r.left) / r.width) * DAY));
  };
  const onPress = (e: PointerEvent<HTMLButtonElement>, blocks: Block[]) => {
    const min = minuteAt(e);
    // Half an hour is 6px wide on a phone: a finger takes the booking from up to 12px beside it.
    const pad = e.pointerType === 'mouse' ? 0 : (12 / e.currentTarget.getBoundingClientRect().width) * DAY;
    const on = blocks.find((k) => min >= k.from && min < k.to) ?? blocks.find((k) => mine(k.b) && min >= k.from - pad && min < k.to + pad);
    press(e, on && mine(on.b) && !moved ? on.b : undefined);
  };
  const onTrack = (e: MouseEvent<HTMLButtonElement>, date: string, blocks: Block[]) => {
    // From the keyboard there is no point on the line to read the time from.
    if (!e.detail) return openDay(date);
    if (dragged.current) return;
    const min = minuteAt(e);
    const on = blocks.find((k) => min >= k.from && min < k.to);
    if (on) return mine(on.b) ? setDraft({ booking: on.b }) : undefined;
    if (date === today && min < Math.floor(nowMin / STEP) * STEP) return openDay(date);
    // From the whole hour clicked, or right after the booking that ends inside it, as long as you usually book, up to what comes next.
    const at = Math.max(Math.floor(min / 60) * 60, ...blocks.filter((k) => k.to <= min).map((k) => k.to), date === today ? Math.floor(nowMin / STEP) * STEP : 0);
    const next = taken.map((t) => (Date.parse(t.starts_at) - Date.parse(kyivAt(date, at))) / 60000).filter((g) => g >= STEP);
    setDraft({ date, from: at, len: Math.min(habit.len, ...next.map((g) => Math.floor(g / STEP) * STEP)) });
  };

  const [state, rest] = pcWords(bookings, data.profiles, me?.id, now, power);
  const next = me && nextOf(bookings, me.id, now);
  /** The schedule comes out for today and tomorrow only: of other days there is nothing to say. */
  const powerOn = (d: string) => (!power || d < today || d > addDays(today, 1) ? '' : power.days.includes(d) ? 'Power all day' : 'Power cuts not published yet');

  return (
    <section>
      <div className="vh">
        <div>
          <h1>Computer</h1>
          <p className="sub">Who uses the shared computer and when. Kyiv time.</p>
        </div>
        <div className="acts"><button className="btn pri" type="button" onClick={book}><Icon name="plus" />Book time</button></div>
      </div>

      <div className="pn pcnow">
        <div data-testid="pc-now"><b>{state}</b> <span>{rest}</span></div>
        {next && Date.parse(next.starts_at) > now && (
          <div><b>{moment(next.starts_at, now)}</b> <span>{['your next time', wait(Date.parse(next.starts_at) - now)].filter(Boolean).join(', ')}</span>{dark(next) && <span className="warn">No power {dark(next)}</span>}</div>
        )}
      </div>

      <div className="pn">
        <div className="ph">
          <h2>{dm(monday)} – {dm(days[6])}</h2>
          <div className="chips">
            <button type="button" aria-pressed={week === 0} onClick={() => setWeek(0)}>This week</button>
            <button type="button" aria-pressed={week === 1} onClick={() => setWeek(1)}>Next week</button>
          </div>
        </div>
        {week === 1 && copied.length > 0 && (
          <p className="pccopy">Nothing of yours here yet.<button className="lnk" type="button" disabled={copying} onClick={() => void copyWeek()}>Copy my times from this week</button></p>
        )}
        <ol className={drag ? 'pcweek carrying' : 'pcweek'} ref={list}>
          {days.map((d) => {
            const blocks = dayBlocks(bookings, d);
            const carried = drag ? dayBlocks([{ ...drag.b, ...drag.to }], d) : [];
            const mid = carried[0] ? pct((carried[0].from + carried[0].to) / 2) : '50%';
            const off = dayBlocks(cuts, d);
            /** The power cuts within a block, over it. */
            const shade = ({ from, to }: Pick<Block, 'from' | 'to'>) => off.filter((c) => c.from < to && c.to > from).map((c) => {
              const a = Math.max(c.from, from), part = (min: number) => `${(min / (to - from)) * 100}%`;
              return <s key={a} style={{ left: part(a - from), width: part(Math.min(c.to, to) - a) }} />;
            });
            const past = d < today, name = `${weekday(d)} ${dm(d)}`;
            return (
              <li key={d} aria-label={name} className={past ? 'past' : d === today ? 'today' : undefined}>
                <div className="pcaxis" aria-hidden="true">{HOURS.map((h) => <span key={h} style={{ left: pct(h * 60) }}>{h}</span>)}</div>
                <b className="pcday">{weekday(d)}<small>{d === today ? 'today' : dm(d)}</small></b>
                <button type="button" className="pctrack" aria-label={`Book ${name}`} disabled={past} onPointerDown={past ? undefined : (e) => onPress(e, blocks)} onClick={(e) => onTrack(e, d, blocks)}>
                  {off.map(({ from, to }) => <s key={from} style={{ left: pct(from), width: pct(to - from) }} />)}
                  {blocks.map(({ b, from, to }) => (
                    <i key={b.id} className={drag?.b.id === b.id ? 'away' : mine(b) && !past ? 'own' : undefined} style={{ left: pct(from), width: pct(to - from), background: ink(b), color: inkOn(ink(b)) }}>{shade({ from, to })}<span>{who(b)}</span></i>
                  ))}
                  {carried.map(({ from, to }) => (
                    <i key="carried" className={no ? 'carried no' : 'carried'} style={{ left: pct(from), width: pct(to - from), ...(!no && { background: MINE, color: inkOn(MINE) }) }}>{shade({ from, to })}<span>You</span></i>
                  ))}
                  {drag?.date === d && <u style={{ left: mid, transform: `translateX(-${mid})` }}>{no || whenDark(drag.to)}</u>}
                  {d === today && <em style={{ left: pct(nowMin) }} />}
                </button>
                <DayText
                  date={d} name={name} past={past} now={now} bookings={bookings} cuts={cuts} free={freeOn(d)} power={powerOn(d)}
                  mine={mine} who={who} ink={ink} onEdit={(b) => setDraft({ booking: b })} onBook={(w) => setDraft(slotIn(d, [w], taken, habit))}
                />
              </li>
            );
          })}
        </ol>
        <p className="hint">Tap free time to book it. Tap your own booking to change it, or hold it and drag it to another time.</p>
        <p className={!power || failed || power.stale ? 'hint warn' : 'hint'}>
          {power
            ? `Stripes are power cuts at the computer (queue 2.2), as changed ${moment(power.updatedAt, now)}. ${failed || power.stale ? 'They may be out of date.' : 'They come out a day ahead and can change.'} `
            : failed ? "Couldn't load the power cuts. " : 'Loading the power cuts… '}
          <a href={POWER_PAGE} target="_blank" rel="noreferrer">Volynoblenergo</a>
        </p>
      </div>

      <BookingDialog draft={draft} onClose={() => setDraft(null)} />
    </section>
  );
}
