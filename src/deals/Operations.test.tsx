import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Profile } from '../lib/types';
import { B, M, PVP, V, baseData, max, vlad } from '../test/fixtures';
import { Operations } from './Operations';

let data: AllData = baseData();
let me: Profile | null = null;
const deal = (id: string, date: string, amt: number) => ({ id, bot_id: PVP, occurred_at: `${date}T10:00:00Z`, gold_qty: 100, amount_eur: amt, status: 'done' as const, source: 'manual' as const, platform: 'g2g' as const, created_by: V });
vi.mock('../data/api', () => ({ deleteRow: vi.fn(), restoreRow: vi.fn(), saveExpense: vi.fn(), savePayout: vi.fn(), deletePayout: vi.fn() }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me }) }));

beforeEach(() => {
  me = null;
  data = baseData();
  data.deals.push(deal('d1', '2026-12-12', 11), deal('d2', '2026-12-13', 6.8));
  data.expenses.push(
    { id: 'x1', date: '2026-12-12', amount_eur: 5, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: null, created_by: M },
    { id: 'x2', date: '2026-12-13', amount_eur: 5, kind: 'other', note: 'Electricity', paid_by: B, payout_id: null, created_by: M },
  );
});

test('the summary shows income, what was paid out and what is on the platforms now', () => {
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByTestId('op-sum')).toHaveTextContent('Income€17.80Paid out€0.00On platforms now€17.80');
});

test('expenses name who paid', () => {
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByText('Bot subscription (Max)')).toBeInTheDocument();
  expect(screen.getByText('Electricity (Bogdan)')).toBeInTheDocument();
});

test('a long list of operations shows the latest 10 and a Show more button', () => {
  data.deals = Array.from({ length: 12 }, (_, i) => deal(`m${i + 1}`, `2026-11-${String(i + 1).padStart(2, '0')}`, 1));
  render(<Operations onEditDeal={() => {}} />);
  expect(document.querySelectorAll('#ctab tbody tr')).toHaveLength(10);
  expect(screen.getByRole('button', { name: 'Show 4 more (4 left)' })).toBeInTheDocument();
});

test('a subscription waiting says it goes back by itself; Other spending waits to be picked', () => {
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByText('shared, paid by Max, returned in the next payout · Subscription · entered by Max')).toBeInTheDocument();
  expect(screen.getByText('invested by Bogdan, to return · Other · entered by Max')).toBeInTheDocument();
});

test('an Other expense returned in part says how much is left and cannot be changed; returned in full, which payout', () => {
  data.payouts.push({ id: 'po1', date: '2026-12-14', amount_eur: 300, note: '', platform: 'g2g', created_by: V });
  data.expenses = [
    { id: 'x3', date: '2026-12-10', amount_eur: 1000, kind: 'other', note: 'Computer', paid_by: V, payout_id: null, returns: [{ payout_id: 'po1', amount_eur: 200 }], created_by: V },
    { id: 'x4', date: '2026-12-11', amount_eur: 10, kind: 'other', note: 'VPN', paid_by: B, payout_id: null, returns: [{ payout_id: 'po1', amount_eur: 10 }], created_by: B },
  ];
  render(<Operations onEditDeal={() => {}} />);
  const row = screen.getByText('Computer (Vlad)').closest('tr')!;
  expect(row).toHaveTextContent('€200.00 of €1,000.00 returned, €800.00 to return · Other · entered by Vlad');
  expect(within(row).queryByRole('button', { name: 'Edit expense' })).not.toBeInTheDocument();
  expect(within(row).queryByRole('button', { name: 'Delete expense' })).not.toBeInTheDocument();
  expect(screen.getByText('VPN (Bogdan)').closest('tr')).toHaveTextContent('returned in payout of 14 Dec · Other');
  expect(screen.getByText('from G2G · returned: Vlad · Computer €200.00, Bogdan · VPN €10.00 · entered by Vlad')).toBeInTheDocument();
});

test('only the owner sees Add payout', () => {
  me = max;
  const { unmount } = render(<Operations onEditDeal={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Add payout' })).not.toBeInTheDocument();
  unmount();
  me = vlad;
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByRole('button', { name: 'Add payout' })).toHaveClass('pri');
});

test('a returned expense says which payout returned it and cannot be edited', () => {
  data.payouts.push({ id: 'po1', date: '2026-12-14', amount_eur: 10, note: '', platform: 'g2g', created_by: V });
  data.expenses[0].payout_id = 'po1';
  render(<Operations onEditDeal={() => {}} />);
  const row = screen.getByText('Bot subscription (Max)').closest('tr')!;
  expect(row).toHaveTextContent('returned in payout of 14 Dec');
  expect(within(row).queryByRole('button', { name: 'Edit expense' })).not.toBeInTheDocument();
  expect(within(row).queryByRole('button', { name: 'Delete expense' })).not.toBeInTheDocument();
});

test('a payout row lists what it returned', () => {
  data.payouts.push({ id: 'po1', date: '2026-12-14', amount_eur: 10, note: '', platform: 'g2g', created_by: V });
  data.expenses[0].payout_id = 'po1';
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByText('from G2G · returned: Max · Bot subscription €5.00 · entered by Vlad')).toBeInTheDocument();
});

test('income and payouts name their platform', () => {
  data.deals = [{ ...deal('d1', '2026-12-12', 11), platform: 'eldorado' }];
  data.expenses = [];
  data.payouts.push({ id: 'po1', date: '2026-12-14', amount_eur: 10, note: '', platform: 'eldorado', created_by: V });
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByText('final amount after commission · Eldorado · entered by Vlad')).toBeInTheDocument();
  expect(screen.getByText('from Eldorado · no expenses returned · entered by Vlad')).toBeInTheDocument();
});

test('operations of the same day are listed by when they were entered, newest first', () => {
  data.deals = [{ ...deal('d1', '2026-12-17', 35.6), created_at: '2026-12-17T08:00:00Z' }];
  data.expenses = [{ id: 'x1', date: '2026-12-17', amount_eur: 6, kind: 'sub', note: 'WoW subscription', paid_by: M, payout_id: 'po1', created_by: V, created_at: '2026-12-17T09:00:00Z' }];
  data.payouts = [{ id: 'po1', date: '2026-12-17', amount_eur: 35.6, note: 'December', platform: 'g2g', created_by: V, created_at: '2026-12-17T10:00:00Z' }];
  render(<Operations onEditDeal={() => {}} />);
  const ops = [...document.querySelectorAll('#ctab tbody tr')].map((r) => r.querySelector('td:nth-child(2)')!.textContent);
  expect(ops).toEqual(['Payout', 'Expense', 'Income']);
});

test('tapping a payout row shows how it is split', async () => {
  data.payouts.push({ id: 'po1', date: '2026-12-14', amount_eur: 10, note: 'December', platform: 'g2g', created_by: V });
  render(<Operations onEditDeal={() => {}} />);
  await userEvent.click(screen.getByText('Payout · December'));
  expect(screen.getByRole('heading', { name: 'Payout · 14 Dec 2026' })).toBeInTheDocument();
});

test('a period keeps only its operations and sums them; On platforms now stays the whole balance', () => {
  render(<Operations onEditDeal={() => {}} range={{ from: '2026-12-13', to: '2026-12-13' }} />);
  expect(document.querySelectorAll('#ctab tbody tr')).toHaveLength(2);
  expect(screen.getByTestId('op-sum')).toHaveTextContent('Income€6.80Paid out€0.00On platforms now€17.80');
});
