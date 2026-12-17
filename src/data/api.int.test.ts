// Runs against the local Supabase stack: npx supabase start && npx supabase db reset && npm run test:int
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { supabase } from '../lib/supabase';
import { deleteBot, deletePayout, deleteRow, loadAll, restoreRow, saveDeal, saveExpense, saveFarmEntry, savePayout } from './api';

const PVP = '00000000-0000-4000-8000-0000000000b1';
const VLAD = '00000000-0000-4000-8000-000000000001';
// Each test records what it creates, and only that is cleaned up: the local database may hold your own test data.
const payoutIds: string[] = [];
const dealIds: string[] = [];
const farmIds: string[] = [];
const expenseIds: string[] = [];
const password = /one local test password: (\S+)/.exec(readFileSync('supabase/seed.sql', 'utf8'))![1];

beforeAll(async () => {
  const { error } = await supabase.auth.signInWithPassword({ email: 'vlad@test.local', password });
  if (error) throw error;
});
afterAll(async () => {
  for (const id of payoutIds) await deletePayout(id).catch(() => undefined);
  await supabase.from('expenses').delete().in('id', expenseIds);
  await supabase.from('deals').delete().in('id', dealIds);
  await supabase.from('farm_entries').delete().in('id', farmIds);
  await supabase.auth.signOut();
});

test('saving the same bot and day twice keeps one entry with the second values', async () => {
  farmIds.push((await saveFarmEntry({ bot_id: PVP, date: '2000-01-01', gold_per_hour: 10, hours: 12, note: '' })).id);
  farmIds.push((await saveFarmEntry({ bot_id: PVP, date: '2000-01-01', gold_per_hour: 11.5, hours: 8, note: 'second' })).id);
  const rows = (await loadAll()).farm.filter((e) => e.bot_id === PVP && e.date === '2000-01-01');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ gold_per_hour: 11.5, hours: 8, note: 'second' });
});

test('deleting a bot that has records explains to archive it instead', async () => {
  await expect(deleteBot(PVP)).rejects.toThrow('This bot has entries or deals. Archive it instead.');
  expect((await loadAll()).bots.some((b) => b.id === PVP)).toBe(true);
});

test('a deleted deal comes back with the same id after undo', async () => {
  const d = await saveDeal({ bot_id: PVP, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 100, amount_eur: 11 });
  dealIds.push(d.id);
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

test('a payout returns part of an Other expense, and undo after delete brings that part back', async () => {
  const x = await saveExpense({ date: '2026-12-03', amount_eur: 10, kind: 'other', note: 'int-payout', paid_by: VLAD });
  expenseIds.push(x.id);
  const id = await savePayout({ date: '2026-12-04', amount_eur: 50, note: '', returns: [{ expense_id: x.id, amount_eur: 4 }] });
  payoutIds.push(id);
  let all = await loadAll();
  expect(all.payouts.find((p) => p.id === id)).toMatchObject({ id, amount_eur: 50, date: '2026-12-04' });
  expect(all.expenses.find((e) => e.id === x.id)?.returns).toEqual([{ payout_id: id, amount_eur: 4 }]);

  const gone = await deletePayout(id);
  expect(gone).toMatchObject({ id, amount_eur: 50, date: '2026-12-04', note: '', returns: [{ expense_id: x.id, amount_eur: 4 }] });
  all = await loadAll();
  expect(all.payouts.some((p) => p.id === id)).toBe(false);
  expect(all.expenses.find((e) => e.id === x.id)?.returns).toEqual([]);

  await savePayout(gone);
  all = await loadAll();
  expect(all.payouts.find((p) => p.id === id)).toMatchObject({ id, amount_eur: 50 });
  expect(all.expenses.find((e) => e.id === x.id)?.returns).toEqual([{ payout_id: id, amount_eur: 4 }]);
});

test('a deleted expense comes back after undo', async () => {
  const x = await saveExpense({ date: '2026-12-05', amount_eur: 7, kind: 'other', note: 'int-payout', paid_by: VLAD });
  expenseIds.push(x.id);
  const gone = await deleteRow('expenses', x.id);
  expect((await loadAll()).expenses.some((e) => e.id === x.id)).toBe(false);
  await restoreRow('expenses', gone);
  expect((await loadAll()).expenses.find((e) => e.id === x.id)).toMatchObject({ amount_eur: 7, paid_by: VLAD, payout_id: null });
});

test('a payout returns waiting subscriptions by itself, and undo after delete re-links them', async () => {
  const x = await saveExpense({ date: '2026-12-03', amount_eur: 5, kind: 'sub', note: 'int-payout', paid_by: VLAD });
  expenseIds.push(x.id);
  const id = await savePayout({ date: '2026-12-04', amount_eur: 50, note: '', returns: [] });
  payoutIds.push(id);
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBe(id);

  const gone = await deletePayout(id);
  expect(gone).toMatchObject({ returns: [], shared_ids: [x.id] });
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBeNull();

  await savePayout(gone);
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBe(id);
});
