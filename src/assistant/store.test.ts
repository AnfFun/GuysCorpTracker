import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { dropChat, loadChat, saveChat, type Chat } from './store';

const NOW = Date.parse('2026-12-31T16:00:00Z'), HOUR = 3600_000;
const chat = (over: Partial<Chat> = {}): Chat => ({ version: 'v1', savedAt: NOW, messages: [{ role: 'user', content: 'hi' }], items: [{ kind: 'user', text: 'hi', thumbs: [] }], tokens: 5, ...over });

beforeEach(async () => { await dropChat('max'); await dropChat('vlad'); });

test('a chat is there after a reload, for its partner only', async () => {
  await saveChat('max', chat());
  expect(await loadChat('max', 'v1', NOW + HOUR)).toEqual(chat());
  expect(await loadChat('vlad', 'v1', NOW + HOUR)).toBeNull();
});

test('a chat is gone after 12 hours of silence and for another version of the assistant', async () => {
  await saveChat('max', chat());
  expect(await loadChat('max', 'v2', NOW)).toBeNull();
  await saveChat('max', chat());
  expect(await loadChat('max', 'v1', NOW + 12 * HOUR - 1)).not.toBeNull();
  expect(await loadChat('max', 'v1', NOW + 12 * HOUR)).toBeNull();
});

test('a card that was being saved when the page closed comes back open', async () => {
  const card = { id: 'c1', state: 'saving' as const, action: { type: 'deal' as const, op: 'delete' as const, deal: { id: 'd1' } as never } };
  await saveChat('max', chat({ items: [{ kind: 'card', card }] }));
  expect((await loadChat('max', 'v1', NOW))!.items[0]).toMatchObject({ card: { state: 'open', error: 'The page was closed while saving. Check whether it was saved.' } });
});

test('dropping a chat removes it, and a browser without a database only forgets', async () => {
  await saveChat('max', chat());
  await dropChat('max');
  expect(await loadChat('max', 'v1', NOW)).toBeNull();
  const real = globalThis.indexedDB;
  // @ts-expect-error a private window of an old browser
  globalThis.indexedDB = undefined;
  await expect(saveChat('max', chat())).resolves.toBeUndefined();
  expect(await loadChat('max', 'v1', NOW)).toBeNull();
  await expect(dropChat('max')).resolves.toBeUndefined();
  globalThis.indexedDB = real;
});
