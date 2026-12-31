import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { kyivToday } from '../lib/dates';
import type { Profile } from '../lib/types';
import { B, M, PVP, V, baseData, bogdan, max, vlad } from '../test/fixtures';
import { DashboardPage } from './DashboardPage';

let data: AllData = baseData();
let me: Profile = max;
const today = kyivToday();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me }) }));

beforeEach(() => {
  me = max;
  data = baseData();
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: `${today}T10:00:00Z`, gold_qty: 4000, amount_eur: 400, status: 'done', source: 'manual', platform: 'g2g', created_by: V });
  data.payouts.push({ id: 'po9', date: today, amount_eur: 300, note: 'Вивід за грудень', platform: 'g2g', created_by: V });
  data.expenses.push(
    { id: 'x1', date: '2026-12-12', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: 'po9', created_by: M },
    { id: 'x2', date: '2026-12-14', amount_eur: 10, kind: 'other', note: 'VPN', paid_by: B, payout_id: null, created_by: B },
    { id: 'x3', date: '2026-12-15', amount_eur: 6, kind: 'sub', note: 'WoW subscription', paid_by: M, payout_id: null, created_by: M },
  );
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

const show = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);
/** The steps under the big number, one string a step. */
const route = () => within(screen.getByRole('list', { name: 'How your share adds up' })).getAllByRole('listitem').map((li) => li.textContent);

test('your share already counts the subscriptions waiting: Max paid the €6 one, so it comes back on his share', () => {
  show();
  expect(screen.getByText('Your share now')).toBeInTheDocument();
  // €100 on the platforms less the €6 subscription is €94, a quarter is €23.50, plus the €6 Max paid.
  expect(screen.getByTestId('my-share')).toHaveTextContent('€29.50');
  expect(screen.queryByTestId('my-invested')).not.toBeInTheDocument();
  // The steps under the big number lead to it, one by one.
  expect(route()).toEqual([
    'On platforms now€100.00',
    'Subscriptions and services−€6.00',
    'Your 25% of €94.00€23.50',
    'Paid by you, comes back+€6.00',
    'Your share€29.50',
  ]);
});

test('each partner sees their own share', () => {
  me = vlad;
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€47.00');
  expect(screen.queryByTestId('my-invested')).not.toBeInTheDocument();
  // Vlad paid none of the subscriptions waiting, so his percentage is where the route ends.
  expect(route()).toEqual(['On platforms now€100.00', 'Subscriptions and services−€6.00', 'Your 50% of €94.00€47.00']);
});

test('with no subscriptions waiting, the route goes straight from the total to your percentage', () => {
  data.expenses = [];
  show();
  expect(route()).toEqual(['On platforms now€100.00', 'Your 25%€25.00']);
  expect(screen.getByTestId('my-share')).toHaveTextContent('€25.00');
});

test('Other spending waiting to be returned shows as Invested under the share, and is not part of it', () => {
  me = bogdan;
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€23.50');
  expect(screen.getByTestId('my-invested')).toHaveTextContent('Invested');
  expect(screen.getByTestId('my-invested')).toHaveTextContent('€10.00');
  expect(route().join()).not.toContain('€10.00');
});

test('with less on the platforms than the subscriptions waiting, a share shows €0.00, not a minus', () => {
  data = baseData();
  data.expenses.push({ id: 'x9', date: '2026-12-15', amount_eur: 6, kind: 'sub', note: 'WoW subscription', paid_by: B, payout_id: null, created_by: B });
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€0.00');
  expect(screen.getByTestId('my-share').textContent).not.toMatch(/[−-]/);
  // The steps would end below zero, so the page says why it is €0.00 instead.
  expect(screen.queryByRole('list', { name: 'How your share adds up' })).not.toBeInTheDocument();
  expect(screen.getByText('The platforms hold €0.00, less than the €6.00 of subscriptions and services to return first.')).toBeInTheDocument();
});

test('when more was paid out than came in, the page says so under €0.00', () => {
  data.payouts[0].amount_eur = 450;
  show();
  expect(screen.getByTestId('my-share')).toHaveTextContent('€0.00');
  expect(screen.getByText('Payouts add up to €50.00 more than the income.')).toBeInTheDocument();
});

test('latest payouts show who withdrew how much and what you got from each', () => {
  show();
  expect(screen.getByText('Vlad withdrew €300.00 from G2G')).toBeInTheDocument();
  expect(screen.getByText('you got €90.00 (share of profit €70.00 + investments €20.00)')).toBeInTheDocument();
});

test("what you got from a payout depends on who is looking", () => {
  me = vlad;
  data.payouts[0].platform = 'eldorado';
  show();
  expect(screen.getByText('Vlad withdrew €300.00 from Eldorado')).toBeInTheDocument();
  expect(screen.getByText('you got €140.00 (share of profit €140.00)')).toBeInTheDocument();
});

test('attention lists investments waiting to be returned', () => {
  show();
  expect(screen.queryByText(/not logged today/)).not.toBeInTheDocument();
  expect(screen.getByText('Bogdan · VPN €10.00 waits to be returned')).toBeInTheDocument();
  // A subscription comes back by itself, so it needs no attention.
  expect(screen.queryByText(/WoW subscription .* waits to be returned/)).not.toBeInTheDocument();
});

test('an Other expense returned in part shows what is left, as Invested and in Attention', () => {
  me = bogdan;
  data.expenses[1].returns = [{ payout_id: 'po9', amount_eur: 4 }];
  show();
  expect(screen.getByTestId('my-invested')).toHaveTextContent('€6.00');
  expect(screen.getByText('Bogdan · VPN €6.00 waits to be returned')).toBeInTheDocument();
});

test('latest deals show what each brought in', () => {
  show();
  expect(screen.getByText('+€400.00')).toBeInTheDocument();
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

test("the three partners' shares of a deal add up to the deal, to the cent", () => {
  data.deals = [{ id: 'small', bot_id: PVP, occurred_at: `${today}T10:00:00Z`, gold_qty: 10, amount_eur: 10.1, status: 'done', source: 'manual', platform: 'g2g', created_by: V }];
  const seen: number[] = [];
  for (const who of [vlad, max, bogdan]) {
    me = who;
    const { unmount } = show();
    const text = screen.getByText('+€10.10').closest('li')!.textContent!;
    seen.push(Number(/your share €([\d.]+)/.exec(text)![1]));
    unmount();
  }
  expect(seen).toEqual([5.05, 2.53, 2.52]);
  expect(Math.round(seen.reduce((s, x) => s + x, 0) * 100)).toBe(1010);
});

test('latest deals sit beside your share; the income split diagram is only on the deals page', () => {
  const { container } = show();
  expect(screen.queryByRole('heading', { name: 'Income split' })).not.toBeInTheDocument();
  expect(container.querySelector('.hero')).toContainElement(screen.getByRole('heading', { name: 'Latest deals' }));
});
