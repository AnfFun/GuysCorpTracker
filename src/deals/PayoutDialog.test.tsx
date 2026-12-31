import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { kyivToday } from '../lib/dates';
import type { Expense, Payout } from '../lib/types';
import { B, M, PVP, V, baseData, vlad } from '../test/fixtures';
import { pickOption, splitRow as row } from '../test/ui';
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
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 1000, amount_eur: 400, status: 'done', source: 'manual', platform: 'g2g', created_by: V });
  data.expenses.push({ ...x1 }, { ...x2 });
  savePayout.mockReset().mockResolvedValue('new-id');
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

const amount = () => screen.getByLabelText('Amount withdrawn, €');

test('the preview returns the subscription by itself and splits the rest by shares', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  // The same breakdown as a saved payout shows, while Vlad types.
  expect(row('Vlad')).toEqual(['Vlad 50%', '€140.00', ['Share of profit €150.00', 'Max: Bot subscription −€10.00']]);
  expect(row('Max')).toEqual(['Max 25%', '€90.00', ['Share of profit €75.00', 'Max: Bot subscription −€5.00', 'Investment back: Bot subscription +€20.00']]);
  expect(row('Bogdan')).toEqual(['Bogdan 25%', '€70.00', ['Share of profit €75.00', 'Max: Bot subscription −€5.00']]);
});

test('a subscription has no checkbox: it is listed as returned automatically', () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByText('Returned automatically: Max · Bot subscription €20.00')).toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: X1 })).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: X2 })).toBeInTheDocument();
});

test('a subscription dated after the payout is not returned by it', () => {
  data.expenses[0].date = '2099-01-01';
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.queryByText(/Returned automatically/)).not.toBeInTheDocument();
});

test('picking an Other expense returns it too; only the picked ones are sent', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  await userEvent.click(screen.getByRole('checkbox', { name: X2 }));
  expect(row('Max')).toEqual(['Max 25%', '€87.50', ['Share of profit €75.00', 'Max: Bot subscription −€5.00', 'Bogdan: VPN −€2.50', 'Investment back: Bot subscription +€20.00']]);
  expect(row('Bogdan')).toEqual(['Bogdan 25%', '€77.50', ['Share of profit €75.00', 'Max: Bot subscription −€5.00', 'Bogdan: VPN −€2.50', 'Investment back: VPN +€10.00']]);
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 300, returns: [{ expense_id: 'x2', amount_eur: 10 }] }));
});

test('a payout smaller than the subscriptions and services waiting is refused', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '5');
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Subscriptions and services waiting (€20.00) add up to more than this payout.');
  expect(savePayout).not.toHaveBeenCalled();
});

test('a comma decimal is read as a decimal', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '100,4');
  expect(row('Vlad')).toEqual(['Vlad 50%', '€40.20', ['Share of profit €50.20', 'Max: Bot subscription −€10.00']]);
});

test('picking more than the payout is refused', async () => {
  data.expenses = [{ ...x2 }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '5');
  await userEvent.click(screen.getByRole('checkbox', { name: X2 }));
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent('The expenses you picked add up to more than the payout.');
  expect(savePayout).not.toHaveBeenCalled();
});

test('more than the money on G2G warns but still saves', async () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '500');
  expect(screen.getByText("That's more than the €400.00 on G2G now.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith({ date: kyivToday(), amount_eur: 500, note: '', platform: 'g2g', returns: [] });
});

test('editing a payout shows the expenses it returned as picked', async () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, note: '', platform: 'g2g', created_by: V };
  data.payouts.push(po1);
  data.expenses[0].payout_id = 'po1';
  data.expenses[1].returns = [{ payout_id: 'po1', amount_eur: 10 }];
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.getByRole('checkbox', { name: X2 })).toBeChecked();
  // The subscription it already returned stays with it.
  expect(screen.getByText('Returned automatically: Max · Bot subscription €20.00')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ id: 'po1', returns: [{ expense_id: 'x2', amount_eur: 10 }] }));
});

test('editing a payout keeps the subscriptions it returned and takes no waiting one', () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, note: '', platform: 'g2g', created_by: V };
  data.payouts.push(po1);
  data.expenses[1].returns = [{ payout_id: 'po1', amount_eur: 10 }];
  // The Bot subscription (12 Dec) is still waiting: it goes back with the next new payout, not this one.
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.queryByText(/Returned automatically/)).not.toBeInTheDocument();
});

const pc: Expense = { id: 'x3', date: '2026-12-10', amount_eur: 1000, kind: 'other', note: 'Computer', paid_by: V, payout_id: null, returns: [], created_by: V };

test('ticking an Other expense fills in all that is left of it', async () => {
  data.expenses = [{ ...pc }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €1,000.00' }));
  expect(screen.getByLabelText('Return now: Computer')).toHaveValue('1000');
});

test('the amount to return is labelled for the eye too', async () => {
  data.expenses = [{ ...pc }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €1,000.00' }));
  expect(screen.getByText('Return now, €')).toBeVisible();
});

test('returning more than the payout says so instead of a split below zero', async () => {
  data.expenses = [{ ...pc }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  await userEvent.click(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €1,000.00' }));
  expect(screen.getByText('Returning €1,000.00 is more than the €300.00 withdrawn.')).toBeInTheDocument();
  expect(screen.queryByRole('list', { name: 'Who gets what' })).not.toBeInTheDocument();
});

test('part of an Other expense can be returned', async () => {
  data.expenses = [{ ...pc }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '300');
  await userEvent.click(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €1,000.00' }));
  await userEvent.clear(screen.getByLabelText('Return now: Computer'));
  await userEvent.type(screen.getByLabelText('Return now: Computer'), '200');
  expect(row('Vlad')).toEqual(['Vlad 50%', '€250.00', ['Share of profit €150.00', 'Vlad: Computer −€100.00', 'Investment back: Computer +€200.00']]);
  expect(row('Max')).toEqual(['Max 25%', '€25.00', ['Share of profit €75.00', 'Vlad: Computer −€50.00']]);
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 300, returns: [{ expense_id: 'x3', amount_eur: 200 }] }));
});

test('an Other expense partly returned before shows what is left, and more than that is refused', async () => {
  data.expenses = [{ ...pc, returns: [{ payout_id: 'po0', amount_eur: 200 }] }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '1000');
  await userEvent.click(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €800.00' }));
  expect(screen.getByLabelText('Return now: Computer')).toHaveValue('800');
  await userEvent.clear(screen.getByLabelText('Return now: Computer'));
  await userEvent.type(screen.getByLabelText('Return now: Computer'), '900');
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(screen.getByRole('alert')).toHaveTextContent("That's more than the €800.00 left of Computer.");
  expect(savePayout).not.toHaveBeenCalled();
});

test('editing a payout fills in what it returned of each Other expense', () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, note: '', platform: 'g2g', created_by: V };
  data.payouts.push(po1);
  data.expenses = [{ ...pc, returns: [{ payout_id: 'po1', amount_eur: 200 }] }];
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  // Its own part counts as not returned yet, so all of it can be returned again.
  expect(screen.getByRole('checkbox', { name: '10 Dec · Vlad · Computer · €1,000.00' })).toBeChecked();
  expect(screen.getByLabelText('Return now: Computer')).toHaveValue('200');
});

test('with nothing to return the list says so', () => {
  data.expenses = [];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByText('No Other spending waits to be returned.')).toBeInTheDocument();
});

test('a payout equal to the picked expenses is accepted', async () => {
  data.expenses = [{ ...x1, amount_eur: 2.2 }, { ...x2, amount_eur: 4.4 }];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.type(amount(), '6.6');
  await userEvent.click(screen.getByRole('checkbox', { name: '14 Dec · Bogdan · VPN · €4.40' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 6.6, returns: [{ expense_id: 'x2', amount_eur: 4.4 }] }));
});

test('withdrawing exactly what is on G2G shows no warning', async () => {
  data.deals = [10.2, 20.4].map((amt, i) => ({ id: `d${i}`, bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 0, amount_eur: amt, status: 'done' as const, source: 'manual' as const, platform: 'g2g' as const, created_by: V }));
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

test('a payout has no withdrawal fee: the whole amount is split', async () => {
  data.expenses = [];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.queryByLabelText('Fee, %')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Fixed fee, €')).not.toBeInTheDocument();
  await userEvent.type(amount(), '300');
  expect(screen.queryByText(/received/)).not.toBeInTheDocument();
  expect(row('Vlad')).toEqual(['Vlad 50%', '€150.00', ['Share of profit €150.00']]);
});

test('the payout dialog uses no system date field', () => {
  const { container } = render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(container.querySelectorAll('select, input[type=date]')).toHaveLength(0);
});

test('a new payout shows what is on G2G now, so Vlad knows how much he can withdraw', () => {
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByTestId('platform-now')).toHaveTextContent('On G2G now€400.00');
});

test('use all puts the whole G2G balance into the amount', async () => {
  data.payouts.push({ id: 'po0', date: '2026-12-11', amount_eur: 112.35, note: '', platform: 'g2g', created_by: V });
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Use all €287.65' }));
  expect(amount()).toHaveValue('287.65');
});

test('editing a payout shows what was available for it, its own amount included', () => {
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 300, note: '', platform: 'g2g', created_by: V };
  data.payouts.push(po1);
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.getByTestId('platform-now')).toHaveTextContent('Available for this payout€400.00');
});

test('with nothing on G2G there is nothing to use', () => {
  data.deals = [];
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByTestId('platform-now')).toHaveTextContent('On G2G now€0.00');
  expect(screen.queryByRole('button', { name: /Use all/ })).not.toBeInTheDocument();
});

/** €100 more, sold on Eldorado. */
const onEldorado = () => data.deals.push({ id: 'd2', bot_id: PVP, occurred_at: '2026-12-11T10:00:00Z', gold_qty: 100, amount_eur: 100, status: 'done', source: 'manual', platform: 'eldorado', created_by: V });

test('a payout from Eldorado shows and uses only the money there', async () => {
  onEldorado();
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  expect(screen.getByTestId('platform-now')).toHaveTextContent('On G2G now€400.00');
  await pickOption('Platform', 'Eldorado');
  expect(screen.getByTestId('platform-now')).toHaveTextContent('On Eldorado now€100.00');
  await userEvent.click(screen.getByRole('button', { name: 'Use all €100.00' }));
  expect(amount()).toHaveValue('100');
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 100, platform: 'eldorado' }));
});

test('switching the platform after Use all warns when the other one holds less', async () => {
  onEldorado();
  render(<PayoutDialog open payout={null} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Use all €400.00' }));
  expect(screen.queryByText(/more than the/)).not.toBeInTheDocument();
  await pickOption('Platform', 'Eldorado');
  expect(screen.getByText("That's more than the €100.00 on Eldorado now.")).toBeInTheDocument();
});

test('an edited payout is available again only on the platform it is from', async () => {
  onEldorado();
  const po1: Payout = { id: 'po1', date: '2026-12-15', amount_eur: 30, note: '', platform: 'eldorado', created_by: V };
  data.payouts.push(po1);
  render(<PayoutDialog open payout={po1} onClose={() => {}} />);
  expect(screen.getByTestId('platform-now')).toHaveTextContent('Available for this payout€100.00');
  await pickOption('Platform', 'G2G');
  expect(screen.getByTestId('platform-now')).toHaveTextContent('Available for this payout€400.00');
});

test('it opens on a draft, and gives back what was saved with the data it was worked out from', async () => {
  const onSaved = vi.fn(), before = data;
  render(<PayoutDialog open payout={null} draft={{ platform: 'g2g', amount: 100, date: '2026-12-20', note: 'Holidays', returns: [{ expense_id: 'x2', amount_eur: 4 }] }} onClose={() => {}} onSaved={onSaved} />);
  expect(amount()).toHaveValue('100');
  expect(screen.getByLabelText('Return now: VPN')).toHaveValue('4');
  await userEvent.click(screen.getByRole('button', { name: 'Save payout' }));
  expect(savePayout).toHaveBeenCalledWith({ date: '2026-12-20', amount_eur: 100, note: 'Holidays', platform: 'g2g', returns: [{ expense_id: 'x2', amount_eur: 4 }] });
  expect(onSaved).toHaveBeenCalledWith({ platform: 'g2g', amount: 100, date: '2026-12-20', note: 'Holidays', returns: [{ expense_id: 'x2', amount_eur: 4 }] }, before);
});
