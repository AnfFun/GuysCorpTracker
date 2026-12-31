import type Anthropic from '@anthropic-ai/sdk';
import type { Card, CardState, Table } from './types';

/** What the chat shows, in order. */
export type Item =
  | { kind: 'user'; text: string; thumbs: string[] }
  | { kind: 'assistant'; text: string }
  | { kind: 'table'; table: Table }
  /** A message from another partner. told: Claude has heard of it. */
  | { kind: 'note'; note: { id: string; from: string; text: string; at: string }; told?: boolean }
  /** told: the state Claude last heard of. */
  | { kind: 'card'; card: Card; told?: CardState };

export interface Chat {
  /** The assistant it began with: another model, prompt or tools can't go on with it. */
  version: string;
  savedAt: number;
  /** The conversation as Claude knows it. */
  messages: Anthropic.Beta.BetaMessageParam[];
  items: Item[];
  /** How long it is for Claude. */
  tokens: number;
}

const QUIET = 12 * 3600_000;
const STORE = 'chats';

const asked = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** Each partner's chat under their own id. IndexedDB and not localStorage: the pictures would push out the orders the
 *  batch helper keeps there. Without a database the chat only lasts until the page is left. */
async function using<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const open = indexedDB.open('assistant', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    const db = await asked(open);
    try {
      return await asked(what(db.transaction(STORE, mode).objectStore(STORE)));
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}

/** A press that was under way when the page closed: nobody knows how it ended. */
const reopened = (i: Item): Item =>
  (i.kind === 'card' && i.card.state === 'saving'
    ? { ...i, card: { ...i.card, state: 'open', error: 'The page was closed while saving. Check whether it was saved.' } } : i);

/** The partner's chat, unless it has been quiet for 12 hours or another version of the assistant answers now. */
export async function loadChat(uid: string, version: string, now: number): Promise<Chat | null> {
  const chat = await using<Chat | undefined>('readonly', (s) => s.get(uid));
  if (!chat || chat.version !== version || now - chat.savedAt >= QUIET) return null;
  return { ...chat, items: chat.items.map(reopened) };
}

export async function saveChat(uid: string, chat: Chat): Promise<void> {
  await using('readwrite', (s) => s.put(chat, uid));
}

export async function dropChat(uid: string): Promise<void> {
  await using('readwrite', (s) => s.delete(uid));
}
