import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { B, baseData, max } from '../test/fixtures';
import { optionsOf, pickOption } from '../test/ui';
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

test('paid by lists only the three partners and starts on the signed-in partner', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  expect(screen.getByRole('button', { name: 'Paid by Max' })).toBeInTheDocument();
  expect(await optionsOf('Paid by')).toEqual(['Vlad', 'Max', 'Bogdan']);
});

test('the expense dialog uses no system select or date field', () => {
  const { container } = render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  expect(container.querySelectorAll('select, input[type=date]')).toHaveLength(0);
});

test('a new expense is saved as paid by the chosen partner', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('What for'), 'VPN');
  await userEvent.type(screen.getByLabelText('Amount, €'), '10');
  await pickOption('Paid by', 'Bogdan');
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(saveExpense).toHaveBeenCalledWith(expect.objectContaining({ note: 'VPN', amount_eur: 10, paid_by: B }));
});

test('an amount with a half cent is rounded up, as the database would: 1.005 is saved as 1.01', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('What for'), 'VPN');
  await userEvent.type(screen.getByLabelText('Amount, €'), '1.005');
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(saveExpense).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 1.01 }));
});

test('an expense is a Subscription, Services or Other', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  expect(await optionsOf('Type')).toEqual(['Subscription', 'Services', 'Other']);
});

test('the hint says how each type of expense is returned', async () => {
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  const shared = "A shared cost: it comes off everyone's share right away and goes back to whoever paid in the next payout.";
  expect(screen.getByText(shared)).toBeInTheDocument();
  await pickOption('Type', 'Services');
  expect(screen.getByText(shared)).toBeInTheDocument();
  await pickOption('Type', 'Other');
  expect(screen.getByText('Shows as “invested” for whoever paid, and goes back when Vlad picks it in a payout.')).toBeInTheDocument();
});

test('a double click saves the expense once', async () => {
  saveExpense.mockReturnValue(new Promise(() => {}));
  render(<ExpenseDialog open expense={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('What for'), 'VPN');
  await userEvent.type(screen.getByLabelText('Amount, €'), '10');
  // Both presses come before the button is drawn disabled.
  const form = screen.getByRole('button', { name: 'Add expense' }).closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(saveExpense).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Add expense' })).toBeDisabled();
});

test('after a failure it can be saved again', async () => {
  saveExpense.mockRejectedValueOnce(new Error('Failed to fetch'));
  const onClose = vi.fn();
  render(<ExpenseDialog open expense={null} onClose={onClose} />);
  await userEvent.type(screen.getByLabelText('What for'), 'VPN');
  await userEvent.type(screen.getByLabelText('Amount, €'), '10');
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(await screen.findByText('Failed to fetch')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(saveExpense).toHaveBeenCalledTimes(2);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('it opens on a draft and gives back what was saved', async () => {
  const onSaved = vi.fn();
  render(<ExpenseDialog open expense={null} draft={{ note: 'Proxy', amount: 7, date: '2026-12-14', kind: 'other', paid_by: B }} onClose={() => {}} onSaved={onSaved} />);
  expect(screen.getByLabelText('What for')).toHaveValue('Proxy');
  expect(screen.getByRole('button', { name: 'Paid by Bogdan' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(saveExpense).toHaveBeenCalledWith({ note: 'Proxy', amount_eur: 7, date: '2026-12-14', kind: 'other', paid_by: B });
  expect(onSaved).toHaveBeenCalledWith({ id: 'new' });
});
