import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { expense, payout, world } from '../test/assistant';
import { B, M, V } from '../test/fixtures';
import { payoutPlan, removePayout, storePayout, type PayoutDraft } from './payoutActions';

const api = vi.hoisted(() => ({ savePayout: vi.fn(), deletePayout: vi.fn() }));
vi.mock('../data/api', () => api);
const ctx = { reload: vi.fn(), show: vi.fn() };
/** G2G holds 421, Eldorado 14.50; Max's subscription (24) waits, and Bogdan's proxy (18, Other). */
let data: AllData;
const draft = (over: Partial<PayoutDraft> = {}): PayoutDraft => ({ platform: 'g2g', amount: 300, date: '2026-12-31', note: '', returns: [], ...over });

beforeEach(() => {
  data = world();
  for (const f of [...Object.values(api), ctx.reload, ctx.show]) f.mockReset();
  api.savePayout.mockResolvedValue('new');
});

test('a payout returns the subscriptions by itself, splits the rest, and says what else waits', () => {
  const p = payoutPlan(draft(), null, data);
  expect(p.auto.map((x) => x.id)).toEqual(['e2']);
  expect(p.waiting.map((x) => x.id)).toEqual(['e1']);
  expect(p).toMatchObject({ there: 421, back: 24, problem: null });
  expect(p.split!.total).toEqual({ [V]: 138, [M]: 93, [B]: 69 });
});

test('an Other expense goes back as far as it is picked', () => {
  const p = payoutPlan(draft({ returns: [{ expense_id: 'e1', amount_eur: 10 }] }), null, data);
  expect(p.back).toBe(34);
  expect(p.split!.total).toEqual({ [V]: 133, [M]: 90.5, [B]: 76.5 });
});

test('what stops a payout is said in the order of the form', () => {
  const why = (over: Partial<PayoutDraft>) => payoutPlan(draft(over), null, data).problem;
  expect(why({ amount: NaN })).toBe('Enter the amount.');
  expect(why({ returns: [{ expense_id: 'e1', amount_eur: 0 }] })).toBe('Enter how much to return of Proxy server.');
  expect(why({ returns: [{ expense_id: 'e1', amount_eur: 18.01 }] })).toBe("That's more than the €18.00 left of Proxy server.");
  expect(why({ amount: 23.99 })).toBe('Subscriptions and services waiting (€24.00) add up to more than this payout.');
  expect(why({ amount: 40, returns: [{ expense_id: 'e1', amount_eur: 18 }] })).toBe('The expenses you picked add up to more than the payout.');
  // Below zero there is no split to show.
  expect(payoutPlan(draft({ amount: 40, returns: [{ expense_id: 'e1', amount_eur: 18 }] }), null, data).split).toBeNull();
});

test('an edited payout keeps what it returned, and its own money counts as still there', () => {
  data.expenses[1].payout_id = 'p1';
  data.expenses[0].returns = [{ payout_id: 'p1', amount_eur: 8 }];
  data.expenses.push(expense({ id: 'e4', kind: 'services', note: 'Server', amount_eur: 5 }));
  const p = payoutPlan(draft({ amount: 100, date: '2026-12-20' }), data.payouts[0], data);
  expect(p.auto.map((x) => x.id)).toEqual(['e2']);
  expect(p.waiting.map((x) => x.id)).toEqual(['e1']);
  expect(p.there).toBe(521);
  // Moved before the subscription was paid, it no longer returns it.
  expect(payoutPlan(draft({ amount: 100, date: '2026-12-01' }), data.payouts[0], data).auto).toEqual([]);
});

test('a new payout is saved in whole cents, and can be undone', async () => {
  await storePayout(draft({ amount: 100.005, note: ' for all ', returns: [{ expense_id: 'e1', amount_eur: 18 }] }), null, ctx);
  expect(api.savePayout).toHaveBeenCalledWith({ date: '2026-12-31', amount_eur: 100.01, note: 'for all', platform: 'g2g', returns: [{ expense_id: 'e1', amount_eur: 18 }] });
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toBe('Payout €100.01 saved');
  await undo();
  expect(api.deletePayout).toHaveBeenCalledWith('new');
});

test('an edited payout has no undo; a deleted one comes back with all it returned', async () => {
  await storePayout(draft(), payout({ id: 'p1' }), ctx);
  expect(api.savePayout).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', amount_eur: 300 }));
  expect(ctx.show).toHaveBeenLastCalledWith('Payout €300.00 updated');
  const gone = { id: 'p1', shared_ids: ['e2'] };
  api.deletePayout.mockResolvedValue(gone);
  await removePayout(payout({ id: 'p1' }), ctx);
  const [text, undo] = ctx.show.mock.calls.at(-1)!;
  expect(text).toBe('Payout €100.00 deleted');
  await undo();
  expect(api.savePayout).toHaveBeenLastCalledWith(gone);
});
