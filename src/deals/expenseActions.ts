import type { ActionCtx } from '../data/actions';
import { deleteRow, restoreRow, saveExpense } from '../data/api';
import { eur } from '../lib/format';
import { roundEur } from '../lib/money';
import type { Expense, ExpenseKind } from '../lib/types';

/** An expense as it is entered; paid_by is the partner who paid it from their own pocket. */
export interface ExpenseDraft {
  note: string;
  amount: number;
  date: string;
  kind: ExpenseKind;
  paid_by: string;
}

/** Why it can't be saved yet, if it can't. */
export const expenseProblem = (d: ExpenseDraft): string | null => {
  if (!d.note.trim()) return 'Say what the money was for.';
  if (!(d.amount > 0)) return 'Enter the amount.';
  return null;
};

/** A payout has returned it, or a part of it: it can't be changed or deleted any more. */
export const settled = (x: Expense): boolean => x.payout_id != null || !!x.returns?.length;

export async function storeExpense(d: ExpenseDraft, expense: Expense | null, { reload, show }: ActionCtx): Promise<Expense> {
  const row = { note: d.note.trim(), amount_eur: roundEur(d.amount), date: d.date, kind: d.kind, paid_by: d.paid_by };
  const saved = await saveExpense(expense ? { id: expense.id, ...row } : row);
  await reload();
  if (expense) show(`Expense ${eur(row.amount_eur)} updated`);
  else show(`Expense ${eur(row.amount_eur)} added`, async () => {
    await deleteRow('expenses', saved.id);
    await reload();
  });
  return saved;
}

export async function removeExpense(x: Expense, { reload, show }: ActionCtx): Promise<void> {
  const old = await deleteRow('expenses', x.id);
  await reload();
  show(`Expense ${eur(x.amount_eur)} deleted`, async () => {
    await restoreRow('expenses', old);
    await reload();
  });
}
