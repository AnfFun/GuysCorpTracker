// Runs against the local Supabase stack: npx supabase start && npx supabase db reset && npm run test:int
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { supabase } from '../lib/supabase';
import { deleteBot, deleteRow, loadAll, restoreRow, saveDeal, saveFarmEntry } from './api';

const PVP = '00000000-0000-4000-8000-0000000000b1';
const password = /one local test password: (\S+)/.exec(readFileSync('supabase/seed.sql', 'utf8'))![1];

beforeAll(async () => {
  const { error } = await supabase.auth.signInWithPassword({ email: 'vlad@test.local', password });
  if (error) throw error;
});
afterAll(async () => {
  await supabase.from('deals').delete().eq('bot_id', PVP);
  await supabase.from('farm_entries').delete().eq('bot_id', PVP);
  await supabase.auth.signOut();
});

test('saving the same bot and day twice keeps one entry with the second values', async () => {
  await saveFarmEntry({ bot_id: PVP, date: '2026-12-01', gold_per_hour: 10, hours: 12, note: '' });
  await saveFarmEntry({ bot_id: PVP, date: '2026-12-01', gold_per_hour: 11.5, hours: 8, note: 'second' });
  const rows = (await loadAll()).farm.filter((e) => e.bot_id === PVP && e.date === '2026-12-01');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ gold_per_hour: 11.5, hours: 8, note: 'second' });
});

test('deleting a bot that has records explains to archive it instead', async () => {
  await expect(deleteBot(PVP)).rejects.toThrow('This bot has entries or deals. Archive it instead.');
  expect((await loadAll()).bots.some((b) => b.id === PVP)).toBe(true);
});

test('a deleted deal comes back with the same id after undo', async () => {
  const d = await saveDeal({ bot_id: PVP, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 100, amount_eur: 11 });
  const gone = await deleteRow('deals', d.id);
  expect((await loadAll()).deals.some((x) => x.id === d.id)).toBe(false);
  await restoreRow('deals', gone);
  const back = (await loadAll()).deals.find((x) => x.id === d.id);
  expect(back).toMatchObject({ gold_qty: 100, amount_eur: 11, status: 'done', source: 'manual' });
});

test('loadAll returns numbers and share periods with their parts', async () => {
  const all = await loadAll();
  expect(all.profiles.map((p) => p.slug).sort()).toEqual(['bogdan', 'max', 'vlad']);
  const first = all.periods.find((p) => p.starts_on === '2026-01-01')!;
  expect(Object.values(first.parts).sort()).toEqual([25, 25, 50]);
});
