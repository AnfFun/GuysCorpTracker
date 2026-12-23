// Runs against the local Supabase stack: npx supabase start && npx supabase db reset && npm run test:int
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { supabase } from '../lib/supabase';
import { deleteTransfer, loadImage, loadTransfers, restoreTransfer, sendImage, sendText, transfersMark } from './api';

const password = /one local test password: (\S+)/.exec(readFileSync('supabase/seed.sql', 'utf8'))![1];
const before = new Set<string>();

beforeAll(async () => {
  const { error } = await supabase.auth.signInWithPassword({ email: 'vlad@test.local', password });
  if (error) throw error;
  (await loadTransfers()).forEach((t) => before.add(t.id));
});
afterAll(async () => {
  for (const t of await loadTransfers()) if (!before.has(t.id)) await deleteTransfer(t, null);
  await supabase.auth.signOut();
});

test('a sent text is the newest item and changes the mark', async () => {
  const mark = await transfersMark();
  await sendText('int-transfer');
  expect((await loadTransfers())[0]).toMatchObject({ body: 'int-transfer', image_path: null });
  expect(await transfersMark()).not.toBe(mark);
});

test('a screenshot is stored, goes away with its row and comes back after undo', async () => {
  await sendImage(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
  const item = (await loadTransfers())[0];
  const file = await loadImage(item.image_path!);
  expect(file.size).toBe(3);
  const gone = await deleteTransfer(item, file);
  await expect(loadImage(item.image_path!)).rejects.toThrow();
  await restoreTransfer(gone);
  expect((await loadTransfers()).find((t) => t.id === item.id)).toEqual(item);
  expect((await loadImage(item.image_path!)).size).toBe(3);
});
