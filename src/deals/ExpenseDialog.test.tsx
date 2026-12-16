import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { B, M, baseData, max } from '../test/fixtures';
import { ExpenseDialog } from './ExpenseDialog';

const saveExpense = vi.fn();
const data = baseData();
vi.mock('../data/api', () => ({ saveExpense: (...a: unknown[]) => saveExpense(...a), deleteRow: vi.fn() }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

beforeEach(() => {
  saveExpense.mockReset().mockResolvedValue({ id: 'new' });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

test('paid by lists only the three partners and starts on the signed-in partner', () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  const select = screen.getByLabelText('Paid by') as HTMLSelectElement;
  expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Vlad', 'Max', 'Bogdan']);
  expect(select.value).toBe(M);
});

test('a new expense is saved as paid by the chosen partner', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('What for'), 'VPN');
  await userEvent.type(screen.getByLabelText('Amount, €'), '10');
  await userEvent.selectOptions(screen.getByLabelText('Paid by'), B);
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(saveExpense).toHaveBeenCalledWith(expect.objectContaining({ note: 'VPN', amount_eur: 10, paid_by: B }));
});
