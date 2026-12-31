import type { AllData } from '../data/api';
import type { Booking, Deal, Expense, Payout } from '../lib/types';
import type { Card, ToolEnv } from '../assistant/types';
import { kyivAt } from '../lib/dates';
import { B, M, PVE, PVP, V, baseData, max } from './fixtures';

/** Thursday 31 December 2026, 18:10 in Kyiv. */
export const NOW = Date.parse('2026-12-31T16:10:00Z');

export const deal = (p: Partial<Deal> & { id: string }): Deal => ({
  bot_id: PVP, occurred_at: '2026-12-30T10:00:00Z', gold_qty: 200, amount_eur: 21, status: 'done', source: 'manual', platform: 'g2g', created_by: V, ...p,
});
export const expense = (p: Partial<Expense> & { id: string }): Expense => ({ date: '2026-12-27', amount_eur: 18, kind: 'other', note: 'Proxy server', paid_by: B, payout_id: null, returns: [], created_by: B, ...p });
export const payout = (p: Partial<Payout> & { id: string }): Payout => ({ date: '2026-12-20', amount_eur: 100, note: '', platform: 'g2g', created_by: V, ...p });
export const booking = (id: string, profile_id: string, date: string, from: number, len: number): Booking => ({ id, profile_id, starts_at: kyivAt(date, from), ends_at: kyivAt(date, from + len) });

export const world = (): AllData => ({
  ...baseData(),
  deals: [
    deal({ id: 'd2' }),
    deal({ id: 'd1', bot_id: PVE, occurred_at: '2026-12-29T10:00:00Z', gold_qty: 150, amount_eur: 14.5, platform: 'eldorado' }),
    deal({ id: 'd0', occurred_at: '2026-11-10T10:00:00Z', gold_qty: 1000, amount_eur: 500 }),
  ],
  expenses: [expense({ id: 'e1' }), expense({ id: 'e2', date: '2026-12-05', amount_eur: 24, kind: 'sub', note: 'Bot subscription', paid_by: M })],
  payouts: [payout({ id: 'p1' })],
  bookings: [booking('b1', V, '2027-01-01', 1080, 180), booking('b2', B, '2027-01-02', 600, 240), booking('b3', M, '2027-01-03', 720, 180)],
});

export const env = (over: Partial<ToolEnv> = {}): ToolEnv => {
  let n = over.cards?.length ?? 0;
  return {
    data: world(), stale: false, me: max, now: NOW, usd: { perDollar: 0.94366, date: '2026-12-30' }, cards: [] as Card[], nextId: () => `c${++n}`,
    power: { cuts: [{ starts_at: kyivAt('2027-01-01', 840), ends_at: kyivAt('2027-01-01', 960) }], days: ['2026-12-31', '2027-01-01'], updatedAt: '2026-12-31T15:00:00Z', stale: false },
    ...over,
  };
};
