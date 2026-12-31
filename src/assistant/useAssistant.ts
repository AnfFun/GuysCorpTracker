import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { usePower } from '../data/PowerProvider';
import type { AllData, Note } from '../data/api';
import { kyivToday } from '../lib/dates';
import { whereN } from '../lib/format';
import { nameOf } from '../lib/people';
import { useToast } from '../shell/Toast';
import { cardText, saveCard } from './cards';
import type { Picture } from './images';
import { contextLine, converse } from './loop';
import { runTool } from './run';
import { dropChat, loadChat, saveChat, type Chat, type Item } from './store';
import { AssistantError, send, type Failure } from './transport';
import type { Action, Card, Table } from './types';
import { weekMessage, weekSummary } from './week';

/** Why the last answer isn't there, and what can be done about it. */
export interface Problem {
  text: string;
  way?: 'retry' | 'reload';
}

const NO_ANSWER: Problem = { text: "The assistant didn't answer.", way: 'retry' };
const WHY: Record<Failure, Problem> = {
  offline: NO_ANSWER, failed: NO_ANSWER, off: NO_ANSWER,
  busy: { text: 'Busy, try again in a minute.', way: 'retry' },
  credits: { text: 'The assistant is out of credits. It will be back when the monthly credits renew.' },
  signin: { text: 'Your session has ended. Sign in again.' },
  updated: { text: 'The site was updated. Reload the page.', way: 'reload' },
  too_big: { text: 'This chat is too long. Start a new one.' },
};
const DOING: Record<string, string> = {
  get_overview: 'Reading the balance…', summarize_period: 'Adding up…', list_deals: 'Reading deals…', list_expenses: 'Reading expenses…', list_payouts: 'Reading payouts…', preview_payout: 'Splitting the payout…',
  list_messages: 'Reading messages…', list_bookings: 'Looking at the schedule…', find_free_time: 'Looking for free time…',
};
const THINKING = 'Thinking…';
const UNFINISHED: Problem = { text: 'The answer is not finished.', way: 'retry' };
/** Stop stands where Send was: a double click on Send must not stop what it just asked. */
const SETTLE = 400;
const LONG = 100_000;
/** How long to wait for fresh data before the week is told from what is here. */
const PATIENCE = 4000;

/** What happened to a card since Claude last heard of it. */
const eventOf = (card: Card, data: AllData): string | null => {
  switch (card.state) {
    case 'saved': return `${card.id} saved`;
    case 'changed': return `${card.id} saved through the form: ${cardText(card, data).lines.map((l) => `${l.label} ${l.was ? `${l.was} → ` : ''}${l.now}`).join(', ')}`;
    case 'undone': return `${card.id} saved, then undone`;
    case 'open': return card.error ? `${card.id} could not be saved: ${card.error}` : `${card.id} not pressed`;
    default: return null;
  }
};

/** One partner's chat with the assistant: what it shows, and what can be done in it. `loadNotes` gives the messages
 *  between the partners. */
export function useAssistant(version: string, loadNotes: () => Promise<Note[]>) {
  const { me, refreshMe } = useAuth();
  const { data, reload } = useData();
  const { power } = usePower();
  const toast = useToast();
  const { pathname } = useLocation();
  const uid = me!.id;

  // The answer comes in pieces over a while; what it works with has to be the latest, not what it was at the start.
  const world = useRef({ data, power, me: me!, reload, page: pathname });
  world.current = { data, power, me: me!, reload, page: pathname };

  const blank = (): Chat => ({ version, savedAt: Date.now(), messages: [], items: [], tokens: 0 });
  const chat = useRef<Chat>(undefined as never);
  chat.current ??= blank();
  const [, redraw] = useState(0);
  const [live, setLive] = useState('');
  const [doing, setDoing] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const request = useRef<AbortController | null>(null);
  /** The chat kept in this browser has been looked for: until then nothing may be added, or it would be lost. */
  const [ready, setReady] = useState(false);
  const asked = useRef(0);
  /** The number of the last card. It goes on in a new chat, so that a late Undo or save can't hit another card. */
  const last = useRef(0);

  const change = (patch: Partial<Chat>) => {
    chat.current = { ...chat.current, ...patch, savedAt: Date.now() };
    redraw((n) => n + 1);
    void saveChat(uid, chat.current);
  };
  const add = (item: Item) => change({ items: [...chat.current.items, item] });
  const patchCard = (id: string, patch: Partial<Card>) =>
    change({ items: chat.current.items.map((i) => (i.kind === 'card' && i.card.id === id ? { ...i, card: { ...i.card, ...patch } } : i)) });
  const cards = () => chat.current.items.flatMap((i) => (i.kind === 'card' ? [i.card] : []));

  const nextId = () => `c${(last.current = Math.max(last.current, ...cards().map((c) => Number(c.id.slice(1)))) + 1)}`;

  useEffect(() => {
    let on = true;
    void loadChat(uid, version, Date.now()).then((old) => {
      if (!on) return;
      if (old && !chat.current.items.length) chat.current = old;
      setReady(true);
    });
    return () => { on = false; request.current?.abort(); };
  }, [uid, version]);

  /** Asks Claude to go on from where the conversation stands. */
  async function ask() {
    const ctl = new AbortController();
    // After Stop or New chat, what still comes belongs to nobody.
    const gone = () => ctl.signal.aborted;
    request.current = ctl;
    asked.current = performance.now();
    setProblem(null);
    setDoing(THINKING);
    let said = '';
    const keep = () => {
      if (said.trim()) add({ kind: 'assistant', text: said.trim() });
      said = '';
      setLive('');
    };
    // What was looked up waits for the words about it: if a card comes instead, it was looked up for the card.
    let found: Table[] = [];
    const show = () => {
      if (found.length) change({ items: [...chat.current.items, ...found.map((table): Item => ({ kind: 'table', table }))] });
      found = [];
    };
    // Loading can hang on a bad connection, and Stop must not wait for it.
    const stopped = new Promise<never>((_ok, no) => ctl.signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))));
    stopped.catch(() => {});
    // The data is loaded anew once for each question, when Claude first looks at it.
    let looked: Promise<AllData | null> | undefined;
    try {
      const { stop, tokens } = await converse(chat.current.messages, {
        send: (messages) => {
          setDoing(THINKING);
          return send(version, messages, { signal: ctl.signal, onText: (piece) => { if (!gone()) { show(); said += piece; setLive(said); } } });
        },
        run: async (name, input) => {
          const fresh = await Promise.race([(looked ??= world.current.reload()), stopped]);
          const notes = name === 'list_messages' ? await Promise.race([loadNotes(), stopped]) : undefined, w = world.current;
          const answer = runTool(name, input, { data: fresh ?? w.data, stale: !fresh, me: w.me, power: w.power, notes, now: Date.now(), cards: cards(), nextId });
          if (answer.replaces) patchCard(answer.replaces, { state: 'replaced', error: undefined });
          if (answer.card) {
            found = [];
            add({ kind: 'card', card: answer.card });
          }
          const { table } = answer;
          if (table && !found.some((t) => JSON.stringify(t) === JSON.stringify(table))) found.push(table);
          return answer;
        },
        onMessages: (messages) => { if (!gone()) change({ messages }); },
        onTool: (name) => { keep(); setDoing(DOING[name] ?? THINKING); },
      });
      if (stop === 'refused') said = '';
      else show();
      keep();
      change({ tokens });
      if (stop === 'refused') setProblem({ text: "I can't help with that." });
      else if (stop !== 'done') setProblem({ text: 'The answer was cut off.', way: 'retry' });
    } catch (e) {
      if (request.current === ctl) { show(); keep(); }
      if (!gone()) {
        if (!(e instanceof AssistantError)) console.error('assistant:', e);
        setProblem(e instanceof AssistantError ? WHY[e.kind] : NO_ANSWER);
      }
    } finally {
      if (request.current === ctl) {
        request.current = null;
        setDoing('');
        setLive('');
      }
    }
  }

  const context = (events: string[], notes: { from: string; text: string }[] = []) => {
    const w = world.current;
    return contextLine({ now: Date.now(), me: w.me, page: w.page, bots: w.data.bots.filter((b) => !b.archived_at).map((b) => whereN(b.name)), events, notes });
  };

  /** Messages from other partners join the end of the chat, each once. Claude isn't asked for anything: it hears of them
   *  with the next message of this person. */
  function showNotes(notes: Note[]) {
    const have = new Set(chat.current.items.flatMap((i) => (i.kind === 'note' ? [i.note.id] : [])));
    const items = notes.filter((n) => !have.has(n.id)).map((n): Item => ({ kind: 'note', note: { id: n.id, from: nameOf(world.current.data.profiles, n.from_id), text: n.body, at: n.created_at } }));
    if (items.length) change({ items: [...chat.current.items, ...items] });
  }

  /** The site speaks first: last week's table, and a few words of Claude's about it. */
  async function tellWeek() {
    if (request.current) return;
    setDoing('Adding up last week…');
    const fresh = await Promise.race([world.current.reload().catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), PATIENCE))]);
    // The person was quicker and has asked something: the table comes, and Claude is busy with their question.
    const { table, facts } = weekSummary(fresh ?? world.current.data, world.current.me, kyivToday());
    if (request.current) return add({ kind: 'table', table });
    change({
      items: [...chat.current.items, { kind: 'table', table }],
      messages: [...chat.current.messages, { role: 'user', content: [{ type: 'text', text: context([]) }, { type: 'text', text: weekMessage(facts) }] }],
    });
    void ask();
  }

  function say(text: string, pictures: Picture[]) {
    if (request.current || (!text.trim() && !pictures.length)) return;
    const w = world.current;
    const events = chat.current.items.flatMap((i) => (i.kind === 'card' && i.told !== i.card.state ? eventOf(i.card, w.data) ?? [] : []));
    const notes = chat.current.items.flatMap((i) => (i.kind === 'note' && !i.told ? [i.note] : []));
    const items = chat.current.items.map((i) => (i.kind === 'card' ? { ...i, told: i.card.state } : i.kind === 'note' ? { ...i, told: true } : i));
    change({
      items: [...items, { kind: 'user', text: text.trim(), thumbs: pictures.map((p) => p.thumb) }],
      messages: [...chat.current.messages, {
        role: 'user',
        content: [
          { type: 'text', text: context(events, notes) },
          ...pictures.map((p) => p.block),
          ...(text.trim() ? [{ type: 'text' as const, text: text.trim() }] : []),
        ],
      }],
    });
    void ask();
  }

  function fresh() {
    request.current?.abort();
    request.current = null;
    chat.current = blank();
    redraw((n) => n + 1);
    setLive('');
    setDoing('');
    setProblem(null);
    void dropChat(uid);
  }

  // Stopped, or the page was closed in the middle: the question is still there and can be asked again.
  const waiting = !doing && !problem && chat.current.messages.at(-1)?.role === 'user' ? UNFINISHED : null;

  return {
    items: chat.current.items, live, doing, problem: problem ?? waiting, busy: !!doing, long: chat.current.tokens > LONG,
    ready, say, fresh, tellWeek, showNotes,
    retry: () => { if (!request.current) void ask(); },
    stop: () => { if (performance.now() - asked.current > SETTLE) request.current?.abort(); },
    press: (card: Card) => saveCard(card, { data: world.current.data, reload: world.current.reload, show: toast.show, refreshMe }, (patch) => patchCard(card.id, patch)),
    /** A card saved through the form, with whatever was changed there. */
    formSaved: (card: Card, action: Action) => patchCard(card.id, { state: 'changed', action, error: undefined, warning: undefined }),
    formUndone: (card: Card) => patchCard(card.id, { state: 'undone' }),
    refuse: (card: Card, error: string) => patchCard(card.id, { error }),
  };
}
