import { kyivAt, kyivToday, weekStart } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { fetchAll } from './paging';
import type { Booking, Bot, Deal, Expense, Line, Payout, Platform, Profile, SharePeriod } from '../lib/types';

export interface AllData {
  profiles: Profile[];
  lines: Line[];
  bots: Bot[];
  deals: Deal[];
  expenses: Expense[];
  payouts: Payout[];
  periods: SharePeriod[];
  /** The shared computer's bookings from this week's Monday on, soonest first. */
  bookings: Booking[];
}

export type Table = 'deals' | 'expenses' | 'bots' | 'pc_bookings';

/** An error with the Postgres code kept, so callers can tell a refused delete from a lost connection. */
export class ApiError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

type Res<T> = { data: T | null; error: { message: string; code?: string } | null };
const must = <T>({ data, error }: Res<T>): T => {
  // 23P01: only the computer's bookings have an exclusion constraint, so this is always two of them overlapping.
  if (error) throw new ApiError(error.code === '23P01' ? 'Someone has already booked part of this time.' : error.message, error.code);
  return data as T;
};

const n = (v: unknown): number => (v == null ? 0 : Number(v));
const toDeal = (r: any): Deal => ({ ...r, gold_qty: n(r.gold_qty), amount_eur: n(r.amount_eur) });
const toExpense = ({ payout_returns: rets, ...r }: any): Expense => ({
  ...r, amount_eur: n(r.amount_eur), note: r.note ?? '', payout_id: r.payout_id ?? null,
  returns: (rets ?? []).map((x: any) => ({ payout_id: x.payout_id, amount_eur: n(x.amount_eur) })),
});
const toPayout = (r: any): Payout => ({ ...r, amount_eur: n(r.amount_eur), note: r.note ?? '' });
const toProfile = (r: any): Profile => ({ id: r.id, slug: r.slug, display_name: r.display_name, initial: r.initial, is_owner: r.is_owner });
const toPeriod = (r: any): SharePeriod => ({
  id: r.id,
  starts_on: r.starts_on,
  parts: Object.fromEntries((r.share_period_parts ?? []).map((p: any) => [p.profile_id, n(p.pct)])),
});

export async function loadAll(): Promise<AllData> {
  // Every list is read page by page with a stable order, so nothing is cut off at the API's 1000-row limit.
  const [profiles, lines, bots, deals, expenses, payouts, periods, bookings] = await Promise.all([
    supabase.from('profiles').select('*').order('slug'),
    supabase.from('lines').select('*'),
    fetchAll<any>((a, b) => supabase.from('bots').select('*').order('created_at').order('name').order('id').range(a, b)),
    fetchAll<any>((a, b) => supabase.from('deals').select('*').order('occurred_at', { ascending: false }).order('id').range(a, b)),
    fetchAll<any>((a, b) => supabase.from('expenses').select('*, payout_returns(payout_id, amount_eur)').order('date', { ascending: false }).order('id').range(a, b)),
    fetchAll<any>((a, b) => supabase.from('payouts').select('*').order('date', { ascending: false }).order('id').range(a, b)),
    fetchAll<any>((a, b) => supabase.from('share_periods').select('id, starts_on, share_period_parts(profile_id, pct)').order('starts_on').range(a, b)),
    fetchAll<any>((a, b) => supabase.from('pc_bookings').select('*').gt('ends_at', kyivAt(weekStart(kyivToday()), 0)).order('starts_at').range(a, b)),
  ]);
  return {
    profiles: must(profiles).map(toProfile),
    lines: must(lines),
    bots,
    deals: deals.map(toDeal),
    expenses: expenses.map(toExpense),
    payouts: payouts.map(toPayout),
    periods: periods.map(toPeriod),
    bookings,
  };
}

export type DealInput = Pick<Deal, 'bot_id' | 'occurred_at' | 'gold_qty' | 'amount_eur' | 'platform'> & { id?: string };

export async function saveDeal({ id, ...d }: DealInput): Promise<Deal> {
  const q = id ? supabase.from('deals').update(d).eq('id', id) : supabase.from('deals').insert(d);
  return toDeal(must(await q.select().single()));
}

export type ExpenseInput = Pick<Expense, 'date' | 'amount_eur' | 'kind' | 'note' | 'paid_by'> & { id?: string };

export async function saveExpense({ id, ...x }: ExpenseInput): Promise<Expense> {
  const q = id ? supabase.from('expenses').update(x).eq('id', id) : supabase.from('expenses').insert(x);
  return toExpense(must(await q.select().single()));
}

type BookedTime = Pick<Booking, 'starts_at' | 'ends_at'>;

/** Books the computer for the signed-in partner: all of the times or, when one of them overlaps a booking, none. */
export async function addBookings(times: BookedTime[]): Promise<Booking[]> {
  return must(await supabase.from('pc_bookings').insert(times).select());
}

/** Moves a booking of the signed-in partner. The database refuses overlaps. */
export async function saveBooking({ id, ...b }: BookedTime & { id: string }): Promise<Booking> {
  return must(await supabase.from('pc_bookings').update(b).eq('id', id).select().single());
}

export async function deleteBookings(ids: string[]): Promise<void> {
  must(await supabase.from('pc_bookings').delete().in('id', ids).select('id'));
}

/** Deletes a row and returns it as it was, for Undo. */
export async function deleteRow(table: Table, id: string): Promise<Record<string, unknown>> {
  return must(await supabase.from(table).delete().eq('id', id).select().single());
}

/** Puts a deleted row back with the same id. An expense's payout links are set only through payouts, so they are left out. */
export async function restoreRow(table: Table, row: Record<string, unknown>): Promise<void> {
  const { payout_id: _link, returns: _returns, ...rest } = row;
  must(await supabase.from(table).insert(table === 'expenses' ? rest : row));
}

/** returns is how much the payout returns of each Other expense Vlad picked, at most what is left of it. A new payout
 *  also returns the subscriptions and services waiting by itself, and an edited one keeps those it returns.
 *  shared_ids is for Undo: bring back exactly those shared costs. */
export type PayoutReturn = { expense_id: string; amount_eur: number };
export type PayoutInput = { id?: string; date: string; amount_eur: number; note: string; platform: Platform; returns: PayoutReturn[]; shared_ids?: string[] };

/** Records or updates a payout and the expenses it returns (owner only). Saving a deleted payout's id brings it back. */
export async function savePayout(p: PayoutInput): Promise<string> {
  return must(await supabase.rpc('save_payout', { p_id: p.id ?? null, p_date: p.date, p_amount: p.amount_eur, p_note: p.note, p_returns: p.returns, p_shared_ids: p.shared_ids ?? null, p_platform: p.platform }));
}

/** Deletes a payout (its expenses wait again) and returns it, for Undo through savePayout. */
export async function deletePayout(id: string): Promise<Required<PayoutInput>> {
  const r: any = must(await supabase.rpc('delete_payout', { p_id: id }));
  return { id: r.id, date: r.date, amount_eur: n(r.amount_eur), note: r.note ?? '', platform: r.platform,
    returns: (r.returns ?? []).map((x: any) => ({ expense_id: x.expense_id, amount_eur: n(x.amount_eur) })), shared_ids: r.shared_ids ?? [] };
}

export async function addBot(b: Pick<Bot, 'line_id' | 'name' | 'vm' | 'color'>): Promise<Bot> {
  return must(await supabase.from('bots').insert(b).select().single());
}

export async function archiveBot(id: string): Promise<void> {
  must(await supabase.from('bots').update({ archived_at: new Date().toISOString() }).eq('id', id));
}

export async function deleteBot(id: string): Promise<void> {
  try {
    await deleteRow('bots', id);
  } catch (err) {
    if (err instanceof ApiError && err.code === '23503') throw new ApiError('This bot has entries or deals. Archive it instead.', err.code);
    throw err;
  }
}

export async function setShares(parts: { profile_id: string; pct: number }[]): Promise<void> {
  must(await supabase.rpc('set_shares', { parts }));
}

export async function updateMyProfile(id: string, patch: Partial<Pick<Profile, 'display_name' | 'initial'>>): Promise<void> {
  must(await supabase.from('profiles').update(patch).eq('id', id));
}

export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new ApiError(error.message, error.code);
}

export async function unarchiveBot(id: string): Promise<void> {
  must(await supabase.from('bots').update({ archived_at: null }).eq('id', id));
}

/** A message from one partner to another. Only the two of them can read it. */
export interface Note {
  id: string;
  from_id: string;
  to_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

/** The latest messages to and from the person signed in, newest first. */
export async function loadNotes(): Promise<Note[]> {
  return must(await supabase.from('partner_notes').select('*').order('created_at', { ascending: false }).order('id').limit(50));
}

/** The same message to each of them, all or none. */
export async function sendNotes(to: string[], body: string): Promise<Note[]> {
  return must(await supabase.from('partner_notes').insert(to.map((to_id) => ({ to_id, body }))).select());
}

export async function readNotes(ids: string[]): Promise<void> {
  must(await supabase.from('partner_notes').update({ read_at: new Date().toISOString() }).in('id', ids));
}

/** Takes back the messages nobody has read yet, and gives how many there were. */
export async function takeBackNotes(ids: string[]): Promise<number> {
  return must<{ id: string }[]>(await supabase.from('partner_notes').delete().in('id', ids).select('id')).length;
}
