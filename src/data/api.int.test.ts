// Runs against the local Supabase stack: npx supabase start && npx supabase db reset && npm run test:int
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { supabase } from '../lib/supabase';
import { addBookings, addBot, deleteBookings, deleteBot, deletePayout, deleteRow, loadAll, restoreRow, saveBooking, saveDeal, saveExpense, savePayout } from './api';

const PVP = '00000000-0000-4000-8000-0000000000b1';
const VLAD = '00000000-0000-4000-8000-000000000001';
// Each test records what it creates, and only that is cleaned up: the local database may hold your own test data.
const payoutIds: string[] = [];
const dealIds: string[] = [];
const botIds: string[] = [];
const expenseIds: string[] = [];
const bookingIds: string[] = [];
const password = /one local test password: (\S+)/.exec(readFileSync('supabase/seed.sql', 'utf8'))![1];

beforeAll(async () => {
  const { error } = await supabase.auth.signInWithPassword({ email: 'vlad@test.local', password });
  if (error) throw error;
});
afterAll(async () => {
  for (const id of payoutIds) await deletePayout(id).catch(() => undefined);
  await supabase.from('expenses').delete().in('id', expenseIds);
  await supabase.from('deals').delete().in('id', dealIds);
  await supabase.from('bots').delete().in('id', botIds);
  await supabase.from('pc_bookings').delete().in('id', bookingIds);
  await supabase.auth.signOut();
});

test('deleting a bot that has records explains to archive it instead', async () => {
  // A bot of the test's own: if the database ever stopped refusing, a real one would be gone.
  const bot = await addBot({ line_id: (await loadAll()).lines[0].id, name: 'Test bot', vm: null, color: '#cfc7bd' });
  botIds.push(bot.id);
  const deal = await saveDeal({ bot_id: bot.id, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 1, amount_eur: 1, platform: 'g2g' });
  dealIds.push(deal.id);
  await expect(deleteBot(bot.id)).rejects.toThrow('This bot has entries or deals. Archive it instead.');
  expect((await loadAll()).bots.some((b) => b.id === bot.id)).toBe(true);
});

test('a deleted deal comes back with the same id after undo', async () => {
  const d = await saveDeal({ bot_id: PVP, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 100, amount_eur: 11, platform: 'eldorado' });
  dealIds.push(d.id);
  const gone = await deleteRow('deals', d.id);
  expect((await loadAll()).deals.some((x) => x.id === d.id)).toBe(false);
  await restoreRow('deals', gone);
  const back = (await loadAll()).deals.find((x) => x.id === d.id);
  expect(back).toMatchObject({ gold_qty: 100, amount_eur: 11, status: 'done', source: 'manual', platform: 'eldorado' });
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
  const id = await savePayout({ date: '2026-12-04', amount_eur: 50, note: '', platform: 'eldorado', returns: [{ expense_id: x.id, amount_eur: 4 }] });
  payoutIds.push(id);
  let all = await loadAll();
  expect(all.payouts.find((p) => p.id === id)).toMatchObject({ id, amount_eur: 50, date: '2026-12-04', platform: 'eldorado' });
  expect(all.expenses.find((e) => e.id === x.id)?.returns).toEqual([{ payout_id: id, amount_eur: 4 }]);

  const gone = await deletePayout(id);
  expect(gone).toMatchObject({ id, amount_eur: 50, date: '2026-12-04', note: '', platform: 'eldorado', returns: [{ expense_id: x.id, amount_eur: 4 }] });
  all = await loadAll();
  expect(all.payouts.some((p) => p.id === id)).toBe(false);
  expect(all.expenses.find((e) => e.id === x.id)?.returns).toEqual([]);

  await savePayout(gone);
  all = await loadAll();
  expect(all.payouts.find((p) => p.id === id)).toMatchObject({ id, amount_eur: 50, platform: 'eldorado' });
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
  const id = await savePayout({ date: '2026-12-04', amount_eur: 50, note: '', platform: 'g2g', returns: [] });
  payoutIds.push(id);
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBe(id);

  const gone = await deletePayout(id);
  expect(gone).toMatchObject({ returns: [], shared_ids: [x.id] });
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBeNull();

  await savePayout(gone);
  expect((await loadAll()).expenses.find((e) => e.id === x.id)?.payout_id).toBe(id);
});

test('the computer is booked once at a time, and a deleted booking comes back after undo', async () => {
  const [b] = await addBookings([{ starts_at: '2041-01-02T16:00:00Z', ends_at: '2041-01-02T20:00:00Z' }]);
  bookingIds.push(b.id);
  expect(b.profile_id).toBe(VLAD);
  // Several at once: all of them or, when one is taken, none.
  const free = { starts_at: '2041-01-03T16:00:00Z', ends_at: '2041-01-03T20:00:00Z' };
  await expect(addBookings([free, { starts_at: '2041-01-02T19:30:00Z', ends_at: '2041-01-02T21:00:00Z' }])).rejects.toThrow('Someone has already booked part of this time.');
  const more = await addBookings([free, { starts_at: '2041-01-04T16:00:00Z', ends_at: '2041-01-04T20:00:00Z' }]);
  bookingIds.push(...more.map((x) => x.id));
  expect(more).toHaveLength(2);
  await deleteBookings(more.map((x) => x.id));
  expect((await loadAll()).bookings.filter((x) => more.some((m) => m.id === x.id))).toEqual([]);

  await saveBooking({ id: b.id, starts_at: '2041-01-02T17:00:00Z', ends_at: '2041-01-02T20:00:00Z' });
  const found = (await loadAll()).bookings.find((x) => x.id === b.id)!;
  expect(Date.parse(found.starts_at)).toBe(Date.parse('2041-01-02T17:00:00Z'));

  const gone = await deleteRow('pc_bookings', b.id);
  expect((await loadAll()).bookings.some((x) => x.id === b.id)).toBe(false);
  await restoreRow('pc_bookings', gone);
  expect((await loadAll()).bookings.some((x) => x.id === b.id)).toBe(true);
});
