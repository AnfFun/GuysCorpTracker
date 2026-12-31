import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { BookingDialog, type Draft } from '../computer/BookingDialog';
import type { Note } from '../data/api';
import { useData } from '../data/DataProvider';
import { DealDialog } from '../deals/DealDialog';
import { ExpenseDialog } from '../deals/ExpenseDialog';
import { PayoutDialog } from '../deals/PayoutDialog';
import { kyivDateOf, kyivMinutes, kyivTimeOf } from '../lib/dates';
import { dm } from '../lib/format';
import { minutes } from '../lib/free';
import { pastedFiles } from '../transfer/clipboard';
import { Icon } from '../ui/Icon';
import { calm, rise, riseEach, send } from '../ui/motion';
import { CardView } from './CardView';
import { TableDialog, TableView } from './TableView';
import { Words } from './Words';
import { staleReason } from './cards';
import { payoutLines } from './payouts';
import { draftOfExpense } from './twins';
import { readPicture, type Picture } from './images';
import { hasForm, type Card, type Table } from './types';
import { useAssistant } from './useAssistant';
import { canListen, listen } from './voice';

const EXAMPLES = ['Add a deal: EU-PVE-Alliance, Eldorado, 300 g, €33', 'Book the computer tomorrow evening for 3 hours', 'How much is my share now?'];
const MOST = 4;

/** The form a card's Edit opens, filled in with what the card holds. A deletion has nothing to edit. */
const bookingDraft = (card: Card): Draft | null => {
  const a = card.action;
  if (a.type !== 'booking' || a.op === 'delete') return null;
  return a.op === 'edit' ? { booking: a.booking, to: a.draft } : { date: a.draft.dates[0], dates: a.draft.dates, from: a.draft.from, len: a.draft.len };
};

/** `onLeave` closes it because a page is to be looked at: the cursor goes there and not back to the circle. */
interface Props {
  version: string;
  open: boolean;
  onClose: () => void;
  onLeave: () => void;
  onBusy: (busy: boolean) => void;
  /** Last week's summary waits to be told; onWeek is called when it is. */
  week: boolean;
  onWeek: () => void;
  /** Messages from the other partners, not shown yet; onRead is called when they are. */
  unread: Note[];
  onRead: (ids: string[]) => void;
  loadNotes: () => Promise<Note[]>;
}

export function Chat({ version, open, onClose, onLeave, onBusy, week, onWeek, unread, onRead, loadNotes }: Props) {
  const a = useAssistant(version, loadNotes);
  const { data } = useData();
  const [text, setText] = useState('');
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [note, setNote] = useState('');
  const [mic, setMic] = useState<{ stop: () => void } | null>(null);
  /** The microphone is on, not only asked for. */
  const [hears, setHears] = useState(false);
  const [editing, setEditing] = useState<Card | null>(null);
  /** The table open in full. */
  const [looking, setLooking] = useState<Table | null>(null);
  const root = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), log = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const hearing = useRef<object | null>(null);

  const hush = () => {
    hearing.current = null;
    setMic(null);
    mic?.stop();
  };
  useEffect(() => {
    if (open) field.current?.focus();
    else if (mic) hush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => mic?.stop(), [mic]);
  useEffect(() => onBusy(a.busy), [a.busy, onBusy]);
  useEffect(() => {
    // After the week, if both wait: a person's words are to be seen, not scrolled away by a table.
    if (!open || !unread.length || week || !a.ready || a.busy) return;
    a.showNotes(unread);
    onRead(unread.map((n) => n.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, unread.length, week, a.ready, a.busy]);
  useEffect(() => {
    if (!open || !week || !a.ready || a.busy) return;
    onWeek();
    void a.tellWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, week, a.ready, a.busy]);
  // New words and cards stay in view: the log glides to them, but opens at its end.
  const was = useRef(false);
  useEffect(() => {
    const el = log.current, glide = was.current && open && !calm();
    was.current = open;
    if (!el) return;
    if (glide && el.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    else el.scrollTop = el.scrollHeight;
  }, [a.items.length, a.live, a.problem, pictures.length, open]);
  // A phone's keyboard covers the bottom of a full-screen window: the window takes what is left above it.
  useEffect(() => {
    const v = window.visualViewport, el = root.current;
    if (!open || !v || !el) return;
    const fit = () => { el.style.setProperty('--vh', `${v.height}px`); el.style.setProperty('--vt', `${v.offsetTop}px`); };
    fit();
    v.addEventListener('resize', fit);
    v.addEventListener('scroll', fit);
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); };
  }, [open]);

  async function take(files: File[]) {
    setNote('');
    const room = MOST - pictures.length;
    if (files.length > room) setNote('Up to 4 pictures in one message.');
    for (const f of files.slice(0, room)) {
      try {
        const p = await readPicture(f);
        setPictures((old) => (old.length < MOST ? [...old, p] : old));
      } catch (e) {
        setNote(e instanceof Error ? e.message : String(e));
      }
    }
  }

  function speak() {
    // Switched off by the person, it still has a last word to give; onEnd comes after it.
    if (mic) return mic.stop();
    const mine = {}, before = text.trim();
    hearing.current = mine;
    setNote('');
    setHears(false);
    // Words that come after the message was sent belong to nothing.
    const heard = listen({
      onReady: () => { if (hearing.current === mine) setHears(true); },
      onText: (t) => { if (hearing.current === mine) setText([before, t.trim()].filter(Boolean).join(' ')); },
      onEnd: (problem) => {
        if (hearing.current !== mine) return;
        hearing.current = null;
        setMic(null);
        if (problem) setNote(problem);
        field.current?.focus();
      },
    });
    if (hearing.current === mine) setMic(heard);
  }

  function submit() {
    if (a.busy || (!text.trim() && !pictures.length)) return;
    hush();
    a.say(text, pictures);
    setText('');
    setPictures([]);
    setNote('');
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    // On a phone there is no Shift+Enter, so Enter makes the new line and the button sends.
    if (e.key === 'Enter' && e.target === field.current && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
      e.preventDefault();
      submit();
    }
  };
  const onPaste = (e: ClipboardEvent) => {
    // File transfer and the batch helper take whatever is pasted anywhere on their pages: not what is pasted here.
    e.stopPropagation();
    const files = pastedFiles(e.clipboardData).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    void take(files);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void take([...e.dataTransfer.files]);
  };

  const edit = (card: Card) => {
    const why = staleReason(card, data);
    if (why) a.refuse(card, why);
    else setEditing(card);
  };
  const act = editing?.action;
  const empty = !a.items.length && !a.busy;

  return (
    <>
      <div className="achat" id="assistant" ref={root} role="dialog" aria-label="Assistant" hidden={!open} onKeyDown={onKey} onPaste={onPaste} onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
        <header>
          {/* The circle gives its place to the window, and the pirate comes along. */}
          <img src="/assistant.webp" alt="" width={36} height={36} className={a.busy ? 'thinking' : undefined} />
          <h2>Assistant</h2>
          {!empty && <button className="lnk" type="button" onClick={() => { hush(); a.fresh(); setNote(''); field.current?.focus(); }}>New chat</button>}
          <button className="ib" type="button" aria-label="Close" onClick={onClose}><Icon name="del" size={20} /></button>
        </header>
        <div className="alog" ref={log} role="log" aria-label="Conversation">
          {empty && (
            <div className="aempty" ref={riseEach}>
              <p>Ask about deals, balances and the computer, or say what to add. Nothing is saved until you press the button on a card.</p>
              {EXAMPLES.map((x) => <button key={x} className="btn sm" type="button" onClick={() => { setText(x); field.current?.focus(); }}>{x}</button>)}
            </div>
          )}
          {/* What is being said stands where it will stay, so that it goes on as the same paragraph. */}
          {[...a.items, ...(a.live.trim() ? [{ kind: 'live' as const, text: a.live.trimStart() }] : [])].map((i, n) => {
            if (i.kind === 'card') return <CardView key={n} card={i.card} onPress={() => void a.press(i.card)} onEdit={hasForm(i.card.action) ? () => edit(i.card) : undefined} />;
            if (i.kind === 'note') return (
              <article key={n} className="anote" aria-label={`Message from ${i.note.from}`} ref={rise}>
                <h3>{`From ${i.note.from} · ${dm(kyivDateOf(i.note.at))} ${kyivTimeOf(i.note.at)}`}</h3>
                <p>{i.note.text}</p>
              </article>
            );
            if (i.kind === 'table') return <TableView key={n} table={i.table} onOpen={() => setLooking(i.table)} onGo={onLeave} />;
            if (i.kind === 'assistant' || i.kind === 'live') return <p key={n} className="asays"><Words text={i.text} live={i.kind === 'live'} /></p>;
            return (
              <div key={n} className="you" ref={send}>
                {i.thumbs.length > 0 && <div className="athumbs">{i.thumbs.map((src, k) => <img key={k} src={src} alt={`Picture ${k + 1}`} />)}</div>}
                {i.text && <p>{i.text}</p>}
              </div>
            );
          })}
          {a.busy && !a.live && <p className="adoing" key={a.doing}>{a.doing}</p>}
          {a.problem && (
            <p className="aproblem" ref={rise}>
              {a.problem.text}
              {a.problem.way === 'retry' && <button className="lnk" type="button" onClick={a.retry}>Try again</button>}
              {a.problem.way === 'reload' && <button className="lnk" type="button" onClick={() => location.reload()}>Reload</button>}
            </p>
          )}
          {a.long && !a.busy && <p className="hint">This chat is getting long. A new one is faster and cheaper.</p>}
        </div>
        <div className="asay">
          {pictures.length > 0 && (
            <div className="athumbs">
              {pictures.map((p, k) => (
                <button key={k} ref={rise} type="button" aria-label={`Take off picture ${k + 1}`} title="Take off" onClick={() => setPictures(pictures.filter((x) => x !== p))}><img src={p.thumb} alt="" /><Icon name="del" size={16} /></button>
              ))}
            </div>
          )}
          <p className="err" role="alert">{note}</p>
          {mic && <p className={hears ? 'amic on' : 'amic'} role="status">{hears ? 'Speak now, in Ukrainian.' : 'Turning the microphone on. Wait…'}</p>}
          <div className="abtns">
            <button className="ib" type="button" aria-label="Attach a picture" title="Attach a picture" onClick={() => file.current?.click()}><Icon name="clip" size={20} /></button>
            <input ref={file} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ''; }} />
            {canListen() && (
              <button className={mic ? 'ib on' : 'ib'} type="button" aria-label={mic ? 'Stop listening' : 'Speak Ukrainian'} title={mic ? 'Stop listening' : 'Speak Ukrainian'} aria-pressed={!!mic} onClick={speak}><Icon name="mic" size={20} /></button>
            )}
            <textarea ref={field} aria-label="Message" rows={1} placeholder="Ask or paste a picture" value={text} onChange={(e) => { if (mic) hush(); setText(e.target.value); }} />
            {a.busy
              ? <button className="ib go" type="button" aria-label="Stop" title="Stop" onClick={a.stop}><Icon key="stop" name="stop" size={20} /></button>
              : <button className="ib go" type="button" aria-label="Send" title="Send" onClick={submit}><Icon key="send" name="send" size={20} /></button>}
          </div>
        </div>
      </div>
      <TableDialog table={looking} onClose={() => setLooking(null)} onGo={() => { setLooking(null); onLeave(); }} />
      {/* The forms stand outside the window: what is pressed or pasted in them is not the chat's. */}
      {editing && act?.type === 'deal' && act.op !== 'delete' && (
        <DealDialog
          open deal={act.deal} draft={act.draft} onClose={() => setEditing(null)} onUndone={() => a.formUndone(editing)}
          onSaved={(d) => a.formSaved(editing, { ...act, draft: { bot_id: d.bot_id, platform: d.platform, date: kyivDateOf(d.occurred_at), gold: d.gold_qty, amount: d.amount_eur } })}
        />
      )}
      {editing && act?.type === 'expense' && act.op !== 'delete' && (
        <ExpenseDialog
          open expense={act.expense} draft={act.draft} onClose={() => setEditing(null)} onUndone={() => a.formUndone(editing)}
          onSaved={(x) => a.formSaved(editing, { ...act, draft: draftOfExpense(x) })}
        />
      )}
      {editing && act?.type === 'payout' && act.op !== 'delete' && (
        <PayoutDialog
          open payout={act.payout} draft={act.draft} onClose={() => setEditing(null)} onUndone={() => a.formUndone(editing)}
          onSaved={(draft, before) => a.formSaved(editing, { ...act, draft, lines: payoutLines(act.op, draft, act.payout, before) })}
        />
      )}
      {editing && act?.type === 'booking' && act.op !== 'delete' && (
        <BookingDialog
          draft={bookingDraft(editing)} onClose={() => setEditing(null)} onUndone={() => a.formUndone(editing)}
          onSaved={(b) => a.formSaved(editing, { ...act, draft: { dates: b.map((x) => kyivDateOf(x.starts_at)).sort(), from: kyivMinutes(b[0].starts_at), len: minutes(b[0]) } })}
        />
      )}
    </>
  );
}
