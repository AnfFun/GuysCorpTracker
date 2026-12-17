import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { kyivToday } from '../lib/dates';
import type { Expense, Payout } from '../lib/types';
import { B, M, PVP, V, baseData, vlad } from '../test/fixtures';
import { PayoutDialog } from './PayoutDialog';

const savePayout = vi.fn();
let data: AllData = baseData();
vi.mock('../data/api', () => ({ savePayout: (...a: unknown[]) => savePayout(...a), deletePayout: vi.fn() }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: vlad }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

const x1: Expense = { id: 'x1', date: '2026-12-12', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: null, created_by: M };
const x2: Expense = { id: 'x2', date: '2026-12-14', amount_eur: 10, kind: 'other', note: 'VPN', paid_by: B, payout_id: null, created_by: B };
const X1 = '12 Dec · Max · Bot subscription · €20.00';
const X2 = '14 Dec · Bogdan · VPN · €10.00';

beforeEach(() => {
  data = baseData();
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 1000, amount_eur: 400, status: 'done', source: 'manual', created_by: V });
  data.expenses.push({ ...x1 }, { ...x2 });
  savePayout.mockReset().mockResolvedValue('new-id');
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

const amount = () => screen.getByLabelText('Amount withdrawn, €');
const feePct = () => screen.getByLabelText('Fee, %');
const feeFixed = () => screen.getByLabelText('Fixed fee, €');

test('the preview returns the picked expense and splits the rest by shares', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  await userEvent.click(screen.getByRole('checkbox', { name: X1 }));
  expect(screen.getByText('Max gets €20.00 back · €280.00 split: Vlad €140.00 · Max €70.00 · Bogdan €70.00')).toBeInTheDocument();
});

test('a comma decimal is read as a decimal', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '100,4');
  expect(screen.getByText('€100.40 split: Vlad €50.20 · Max €25.10 · Bogdan €25.10')).toBeInTheDocument();
});

test('picking more than the payout is refused', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '10');
  await userEvent.click(screen.getByRole('checkbox', { name: X1 }));
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent('The expenses you picked add up to more than the payout.');
  expect(savePayout).not.toHaveBeenCalled();
});

test('more than the money on G2G warns but still saves', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '500');
  expect(screen.getByText("That's more than the €400.00 on G2G now.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith({ date: kyivToday(), amount_eur: 500, fee_pct: null, fee_fixed_eur: null, note: '', expense_ids: [] });
});

test('editing a payout shows the expenses it returned as picked', async () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V };
  data.payouts.push(po1);
  data.expenses[0].payout_id = 'po1';
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.getByRole('checkbox', { name: X1 })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: X2 })).not.toBeChecked();
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ id: 'po1', expense_ids: ['x1'] }));
});

test('with nothing to return the list says so', () => {
  data.expenses = [];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByText('Nothing to return.')).toBeInTheDocument();
});

test('a payout equal to the picked expenses is accepted', async () => {
  data.expenses = [{ ...x1, amount_eur: 2.2 }, { ...x2, amount_eur: 4.4 }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '6.6');
  await userEvent.click(screen.getByRole('checkbox', { name: '12 Dec · Max · Bot subscription · €2.20' }));
  await userEvent.click(screen.getByRole('checkbox', { name: '14 Dec · Bogdan · VPN · €4.40' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 6.6, expense_ids: ['x1', 'x2'] }));
});

test('withdrawing exactly what is on G2G shows no warning', async () => {
  data.deals = [10.2, 20.4].map((amt, i) => ({ id: `d${i}`, bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 0, amount_eur: amt, status: 'done' as const, source: 'manual' as const, created_by: V }));
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '30.6');
  expect(screen.queryByText(/more than the/)).not.toBeInTheDocument();
});

test('a double click saves the payout once', async () => {
  savePayout.mockReturnValue(new Promise(() => {}));
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '100');
  await userEvent.dblClick(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledTimes(1);
});

test('the G2G fee comes off the withdrawn amount before the split', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  await userEvent.type(feePct(), '2,99');
  await userEvent.type(feeFixed(), '2.99');
  await userEvent.click(screen.getByRole('checkbox', { name: X1 }));
  expect(screen.getByText('Fee €11.96 · received €288.04')).toBeInTheDocument();
  expect(screen.getByText('Max gets €20.00 back · €268.04 split: Vlad €134.02 · Max €67.01 · Bogdan €67.01')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 300, fee_pct: 2.99, fee_fixed_eur: 2.99, expense_ids: ['x1'] }));
});

test("the last payout's fee is filled in for the next one", () => {
  data.payouts.push({ id: 'po0', date: '2026-12-01', amount_eur: 100, fee_pct: 2.99, fee_fixed_eur: 2.99, note: '', created_by: V });
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(feePct()).toHaveValue('2.99');
  expect(feeFixed()).toHaveValue('2.99');
});

test('a fee that eats the whole payout is refused', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '3');
  await userEvent.type(feeFixed(), '3');
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent('The fee takes the whole payout.');
  expect(savePayout).not.toHaveBeenCalled();
});

test('the picked expenses must fit in what is left after the fee', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '20');
  await userEvent.type(feePct(), '10');
  await userEvent.click(screen.getByRole('checkbox', { name: X1 }));
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent('The expenses you picked add up to more than the payout.');
  expect(savePayout).not.toHaveBeenCalled();
});

test('the payout dialog uses no system date field', () => {
  const { container } = render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(container.querySelectorAll('select, input[type=date]')).toHaveLength(0);
});

test('a new payout shows what is on G2G now, so Vlad knows how much he can withdraw', () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByTestId('g2g-now')).toHaveTextContent('On G2G now€400.00');
});

test('use all puts the whole G2G balance into the amount', async () => {
  data.payouts.push({ id: 'po0', date: '2026-12-11', amount_eur: 112.35, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V });
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Use all €287.65' }));
  expect(amount()).toHaveValue('287.65');
});

test('editing a payout shows what was available for it, its own amount included', () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V };
  data.payouts.push(po1);
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.getByTestId('g2g-now')).toHaveTextContent('Available for this payout€400.00');
});

test('with nothing on G2G there is nothing to use', () => {
  data.deals = [];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByTestId('g2g-now')).toHaveTextContent('On G2G now€0.00');
  expect(screen.queryByRole('button', { name: /Use all/ })).not.toBeInTheDocument();
});
