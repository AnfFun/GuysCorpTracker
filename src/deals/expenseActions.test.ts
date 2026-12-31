import { beforeEach, expect, test, vi } from 'vitest';
import { expense } from '../test/assistant';
import { B, M } from '../test/fixtures';
import { expenseProblem, removeExpense, storeExpense, type ExpenseDraft } from './expenseActions';

const api = vi.hoisted(() => ({ saveExpense: vi.fn(), deleteRow: vi.fn(), restoreRow: vi.fn() }));
vi.mock('../data/api', () => api);
const draft: ExpenseDraft = { note: ' VPN ', amount: 10.005, date: '2026-12-30', kind: 'services', paid_by: B };
const ctx = { reload: vi.fn(), show: vi.fn() };

beforeEach(() => {
  for (const f of [...Object.values(api), ctx.reload, ctx.show]) f.mockReset();
  api.saveExpense.mockResolvedValue(expense({ id: 'new' }));
  api.deleteRow.mockResolvedValue({ id: 'e1' });
});

test('what is wrong with an expense is said in the order of the form', () => {
  expect(expenseProblem({ ...draft, note: '  ', amount: NaN })).toBe('Say what the money was for.');
  expect(expenseProblem({ ...draft, amount: 0 })).toBe('Enter the amount.');
  expect(expenseProblem(draft)).toBeNull();
});

test('a new expense is saved in whole cents, and can be undone', async () => {
  expect((await storeExpense(draft, null, ctx)).id).toBe('new');
  expect(api.saveExpense).toHaveBeenCalledWith({ note: 'VPN', amount_eur: 10.01, date: '2026-12-30', kind: 'services', paid_by: B });
  const [text, undo] = ctx.show.mock.calls[0];
  expect(text).toBe('Expense €10.01 added');
  await undo();
  expect(api.deleteRow).toHaveBeenCalledWith('expenses', 'new');
  expect(ctx.reload).toHaveBeenCalledTimes(2);
});

test('an edited expense has no undo; a deleted one can be put back', async () => {
  await storeExpense({ ...draft, paid_by: M }, expense({ id: 'e1' }), ctx);
  expect(api.saveExpense).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1', paid_by: M }));
  expect(ctx.show).toHaveBeenLastCalledWith('Expense €10.01 updated');
  await removeExpense(expense({ id: 'e1' }), ctx);
  const [text, undo] = ctx.show.mock.calls.at(-1)!;
  expect(text).toBe('Expense €18.00 deleted');
  await undo();
  expect(api.restoreRow).toHaveBeenCalledWith('expenses', { id: 'e1' });
});
