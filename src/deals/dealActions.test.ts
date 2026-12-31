import { beforeEach, expect, test, vi } from 'vitest';
import { kyivDateOf } from '../lib/dates';
import type { Deal } from '../lib/types';
import { PVE, PVP } from '../test/fixtures';
import { dealProblem, removeDeal, storeDeal, type DealDraft } from './dealActions';

const saveDeal = vi.fn(), deleteRow = vi.fn(), restoreRow = vi.fn();
vi.mock('../data/api', () => ({
  saveDeal: (...a: unknown[]) => saveDeal(...a), deleteRow: (...a: unknown[]) => deleteRow(...a), restoreRow: (...a: unknown[]) => restoreRow(...a),
}));

const draft: DealDraft = { bot_id: PVE, platform: 'eldorado', date: '2026-12-12', gold: 300, amount: 33 };
const old: Deal = { id: 'd1', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 100, amount_eur: 10, status: 'done', source: 'manual', platform: 'g2g', created_by: null };
const ctx = { reload: vi.fn(), show: vi.fn() };

beforeEach(() => {
  saveDeal.mockReset().mockResolvedValue({ ...old, id: 'new' });
  deleteRow.mockReset().mockResolvedValue({ id: 'd1' });
  restoreRow.mockReset();
  ctx.reload.mockReset().mockResolvedValue(null);
  ctx.show.mockReset();
});

test('what is wrong with a deal is said in the order of the form', () => {
  expect(dealProblem({ ...draft, gold: NaN, amount: 0 })).toBe('Enter how much gold the deal was for.');
  expect(dealProblem({ ...draft, amount: NaN, bot_id: '' })).toBe('Enter the final amount after commission.');
  expect(dealProblem({ ...draft, bot_id: '' })).toBe('Add a bot first.');
  expect(dealProblem(draft)).toBeNull();
});

test('a new deal is saved on its day in whole cents, and can be undone', async () => {
  const saved = await storeDeal({ ...draft, amount: 33.004 }, null, ctx);
  const row = saveDeal.mock.calls[0][0];
  expect(row).toMatchObject({ bot_id: PVE, platform: 'eldorado', gold_qty: 300, amount_eur: 33 });
  expect(row.id).toBeUndefined();
  expect(kyivDateOf(row.occurred_at)).toBe('2026-12-12');
  expect(saved.id).toBe('new');
  expect(ctx.reload).toHaveBeenCalledTimes(1);
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toBe('Deal of €33.00 added');
  await undo();
  expect(deleteRow).toHaveBeenCalledWith('deals', 'new');
  expect(ctx.reload).toHaveBeenCalledTimes(2);
});

test('an edited deal keeps its time of day unless the date changes, and has no undo', async () => {
  await storeDeal(draft, old, ctx);
  expect(saveDeal).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'd1', occurred_at: '2026-12-12T10:00:00Z' }));
  expect(ctx.show).toHaveBeenLastCalledWith('Deal of €33.00 updated');
  await storeDeal({ ...draft, date: '2026-12-11' }, old, ctx);
  expect(kyivDateOf(saveDeal.mock.calls[1][0].occurred_at)).toBe('2026-12-11');
});

test('a deleted deal can be put back as it was', async () => {
  await removeDeal(old, ctx);
  expect(deleteRow).toHaveBeenCalledWith('deals', 'd1');
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toBe('Deal of €10.00 deleted');
  await undo();
  expect(restoreRow).toHaveBeenCalledWith('deals', { id: 'd1' });
});

test('a refused save is thrown to whoever asked, without a toast', async () => {
  saveDeal.mockRejectedValue(new Error('no connection'));
  await expect(storeDeal(draft, null, ctx)).rejects.toThrow('no connection');
  expect(ctx.show).not.toHaveBeenCalled();
});
