import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { M, PVP, V, baseData } from '../test/fixtures';
import { Operations } from './Operations';

const data: AllData = baseData();
const deal = (id: string, date: string, amt: number) => ({ id, bot_id: PVP, occurred_at: `${date}T10:00:00Z`, gold_qty: 100, amount_eur: amt, status: 'done' as const, source: 'manual' as const, created_by: V });
data.deals.push(deal('d1', '2026-12-12', 11), deal('d2', '2026-12-13', 6.8));
data.expenses.push(
  { id: 'x1', date: '2026-12-12', amount_eur: 5, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: null, created_by: M },
  { id: 'x2', date: '2026-12-13', amount_eur: 5, kind: 'other', note: 'Electricity', paid_by: null, payout_id: null, created_by: M },
);
vi.mock('../data/api', () => ({ deleteRow: vi.fn(), restoreRow: vi.fn(), saveExpense: vi.fn() }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: null }) }));

test('the summary takes expenses off the income', () => {
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByTestId('op-sum')).toHaveTextContent('Income€17.80Expenses-€10.00Our profit (potential)€7.80');
});

test('expenses name who paid, or G2G money', () => {
  render(<Operations onEditDeal={() => {}} />);
  expect(screen.getByText('Bot subscription (Max)')).toBeInTheDocument();
  expect(screen.getByText('Electricity (G2G money)')).toBeInTheDocument();
});

test('a long list of operations shows the latest 10 and a Show more button', () => {
  const many = baseData();
  for (let i = 1; i <= 12; i++) many.deals.push(deal(`m${i}`, `2026-11-${String(i).padStart(2, '0')}`, 1));
  data.deals = many.deals;
  render(<Operations onEditDeal={() => {}} />);
  expect(document.querySelectorAll('#ctab tbody tr')).toHaveLength(10);
  expect(screen.getByRole('button', { name: 'Show 4 more (4 left)' })).toBeInTheDocument();
});
