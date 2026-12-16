import { useEffect, useRef, useState, type FormEvent } from 'react';
import { deleteRow, saveFarmEntry } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dm, eur, parseNum, shortN } from '../lib/format';
import { avgPricePerGold } from '../lib/money';
import type { FarmEntry } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Gold } from '../ui/Gold';

/** A request from elsewhere on the page to log or edit a bot's day. `n` makes repeated requests distinct. */
export interface Focus {
  botId: string;
  date?: string;
  n: number;
}

const str = (x: number | undefined) => (x == null ? '' : String(x));

export function EntryForm({ focus }: { focus: Focus | null }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const bots = data.bots.filter((b) => !b.archived_at);
  const firstOpen = () => (bots.find((b) => !data.farm.some((e) => e.bot_id === b.id && e.date === today)) ?? bots[0])?.id ?? '';

  const [bot, setBot] = useState(firstOpen);
  const [date, setDate] = useState(today);
  const [gph, setGph] = useState('');
  const [hrs, setHrs] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const filledFrom = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const gphInput = useRef<HTMLInputElement>(null);

  const existing = (b: string, d: string) => data.farm.find((e) => e.bot_id === b && e.date === d);
  const fill = (e: FarmEntry | undefined) => {
    if (e) {
      setGph(str(e.gold_per_hour));
      setHrs(str(e.hours));
      setNote(e.note);
      filledFrom.current = e.id;
    } else if (filledFrom.current) {
      setGph('');
      setHrs('');
      setNote('');
      filledFrom.current = null;
    }
    setErr('');
  };
  const pick = (b: string, d: string) => {
    setBot(b);
    setDate(d);
    fill(existing(b, d));
  };

  useEffect(() => {
    if (!focus) return;
    pick(focus.botId, focus.date ?? today);
    form.current?.scrollIntoView?.({ behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    gphInput.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);

  const ex = existing(bot, date);
  const g = parseNum(gph), h = parseNum(hrs);
  const bad = !(g >= 0) || !(h >= 0) || h > 24;
  const price = avgPricePerGold(data.deals, today);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!gph.trim()) return setErr('Enter gold per hour.');
    if (!hrs.trim()) return setErr('Enter hours.');
    if (bad) return setErr('Both numbers must be 0 or more, hours up to 24.');
    if (!bot) return setErr('Add a bot first.');
    setErr('');
    const row = { bot_id: bot, date, gold_per_hour: g, hours: h, note: note.trim() };
    try {
      const saved = await saveFarmEntry(ex ? { id: ex.id, ...row } : row);
      const name = shortN(data.bots.find((b) => b.id === bot)?.name ?? '');
      toast.show(`Entry ${name} for ${dm(date)} ${ex ? 'updated' : 'saved'}`, async () => {
        if (ex) await saveFarmEntry({ id: ex.id, bot_id: ex.bot_id, date: ex.date, gold_per_hour: ex.gold_per_hour, hours: ex.hours, note: ex.note });
        else if (saved?.id) await deleteRow('farm_entries', saved.id);
        await reload();
      });
      setGph('');
      setHrs('');
      setNote('');
      filledFrom.current = null;
      setDate(today);
      await reload();
      const next = bots.find((b) => b.id !== bot && !data.farm.some((x) => x.bot_id === b.id && x.date === today));
      if (next) setBot(next.id);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    }
  }

  const clear = () => {
    setGph('');
    setHrs('');
    setNote('');
    setDate(today);
    setErr('');
    filledFrom.current = null;
  };

  return (
    <form ref={form} className="pn side entry" onSubmit={submit} noValidate>
      <h2>{ex ? `Editing entry for ${dm(date)}` : 'New entry'}</h2>
      <div className="g2">
        <label>Bot
          <select value={bot} onChange={(e) => pick(e.target.value, date)}>
            {bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label>Date<input type="date" value={date} max={today} onChange={(e) => pick(bot, e.target.value || today)} /></label>
      </div>
      <div className="g2">
        <label>Gold per hour<span className="ci"><input ref={gphInput} aria-label="Gold per hour" inputMode="decimal" autoComplete="off" placeholder="0" value={gph} onChange={(e) => setGph(e.target.value)} /><i className="cg">g/h</i></span></label>
        <label>Hours<span className="ci"><input aria-label="Hours" inputMode="decimal" autoComplete="off" placeholder="0" value={hrs} onChange={(e) => setHrs(e.target.value)} /><i>h</i></span></label>
      </div>
      <label>Note<input autoComplete="off" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="prev">
        {!gph.trim() || !hrs.trim() ? (
          <p>Enter gold per hour and hours to see roughly how much was earned.</p>
        ) : bad ? (
          <p>Both numbers must be 0 or more, hours up to 24.</p>
        ) : (
          <dl>
            <div><dt>≈ Gold earned</dt><dd><Gold value={g * h} short /></dd></div>
            <div><dt>≈ In euro</dt><dd>{eur(g * h * price)}</dd></div>
          </dl>
        )}
      </div>
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit">{ex ? 'Update entry' : 'Save entry'}</button>
        <button className="btn" type="button" onClick={clear}>Clear</button>
      </div>
      <p className="hint">Hours = how long the bot ran or stood on the auction that day. Earned ≈ gold per hour × hours.</p>
    </form>
  );
}
