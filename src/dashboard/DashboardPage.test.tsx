import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { kyivToday } from '../lib/dates';
import { monthLabel, periodRange } from '../lib/period';
import type { Profile } from '../lib/types';
import { B, M, PVP, V, baseData, max, vlad } from '../test/fixtures';
import { DashboardPage } from './DashboardPage';

let data: AllData = baseData();
let me: Profile = max;
const today = kyivToday();
const MON = monthLabel(today.slice(0, 7)).slice(0, 3);
const lastMonthDay = periodRange({ kind: 'last-month' }, today).from!.slice(0, 8) + '15';
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me }) }));

beforeEach(() => {
  me = max;
  data = baseData();
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: `${today}T10:00:00Z`, gold_qty: 4000, amount_eur: 400, status: 'done', source: 'manual', created_by: V });
  data.payouts.push({ id: 'po9', date: today, amount_eur: 300, fee_pct: 2.99, fee_fixed_eur: 2.99, note: 'Вивід за грудень', created_by: V });
  data.expenses.push(
    { id: 'x1', date: '2026-12-12', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: 'po9', created_by: M },
    { id: 'x2', date: '2026-12-14', amount_eur: 10, kind: 'other', note: 'VPN', paid_by: B, payout_id: null, created_by: B },
    { id: 'x3', date: '2026-12-15', amount_eur: 6, kind: 'sub', note: 'WoW subscription', paid_by: M, payout_id: null, created_by: M },
  );
  data.farm.push({ id: 'f1', bot_id: PVP, date: kyivToday(), gold_per_hour: 10, hours: 10, note: '', created_by: M, updated_by: null });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

const show = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);

test('the dashboard leads with your share of the money on G2G now and what you invested', () => {
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€25.00');
  expect(screen.getByText('+ €6.00 invested, waiting to be returned')).toBeInTheDocument();
  expect(screen.getByTestId('dash-trio')).toHaveTextContent(`G2G now€100.00Your share25%Income, ${MON}€100.00Paid out, ${MON}€87.01`);
});

test('each partner sees his own share', () => {
  me = vlad;
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€50.00');
  expect(screen.queryByText(/invested, waiting/)).not.toBeInTheDocument();
  expect(screen.getByTestId('dash-trio')).toHaveTextContent(`Income, ${MON}€200.00Paid out, ${MON}€134.02`);
});

test('latest payouts show the G2G fee and what you got from each', () => {
  show();
  expect(screen.getByText('withdrawn €300.00 · fee €11.96 · Vlad received €288.04')).toBeInTheDocument();
  expect(screen.getByText('you got €87.01 (share of profit €67.01 + investments €20.00)')).toBeInTheDocument();
});

test("what you got from a payout depends on who is looking", () => {
  me = vlad;
  show();
  expect(screen.getByText('you got €134.02 (share of profit €134.02)')).toBeInTheDocument();
});

test('attention lists bots not logged today and investments waiting to be returned', () => {
  show();
  expect(screen.getByText('Alliance PvE: not logged today')).toBeInTheDocument();
  expect(screen.queryByText('Alliance PvP: not logged today')).not.toBeInTheDocument();
  expect(screen.getByText('Bogdan · VPN €10.00 waits to be returned')).toBeInTheDocument();
  expect(screen.getByText('Max · WoW subscription €6.00 waits to be returned')).toBeInTheDocument();
});

test('latest deals show what each brought in', () => {
  show();
  expect(screen.getByText('+€400.00')).toBeInTheDocument();
});

test('income and paid out count this month only; G2G now is the whole balance', () => {
  data.deals.push({ id: 'old', bot_id: PVP, occurred_at: `${lastMonthDay}T10:00:00Z`, gold_qty: 1000, amount_eur: 100, status: 'done', source: 'manual', created_by: V });
  data.payouts.push({ id: 'oldp', date: lastMonthDay, amount_eur: 50, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V });
  show();
  expect(screen.getByTestId('dash-trio')).toHaveTextContent(`G2G now€150.00Your share25%Income, ${MON}€100.00Paid out, ${MON}€87.01`);
});

test('a note explains that paid out is your part after the G2G withdrawal fee', async () => {
  show();
  await userEvent.hover(screen.getByRole('button', { name: 'About Paid out' }));
  expect(screen.getByRole('tooltip')).toHaveTextContent("Your part of this month's payouts: share of profit plus investments returned, after G2G's withdrawal fee where one was entered.");
});

test('a tap opens the note and leaves it open', async () => {
  show();
  await userEvent.click(screen.getByRole('button', { name: 'About Income' }));
  expect(screen.getByRole('tooltip')).toHaveTextContent("Your share of this month's deals");
});

test('each latest deal shows your share of it under the total', () => {
  show();
  const row = screen.getByText('+€400.00').closest('li')!;
  expect(row).toHaveTextContent('your share €100.00');
});

test("another partner sees his own share of the same deal", () => {
  me = vlad;
  show();
  expect(screen.getByText('+€400.00').closest('li')!).toHaveTextContent('your share €200.00');
});
