import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { PVP, V, baseData } from '../test/fixtures';
import { DealsTable } from './DealsTable';

const data: AllData = baseData();
const deal = (id: string, date: string, amt: number) => ({ id, bot_id: PVP, occurred_at: `${date}T10:00:00Z`, gold_qty: 100, amount_eur: amt, status: 'done' as const, source: 'manual' as const, created_by: V });
data.deals.push(deal('d1', '2026-12-12', 11), deal('d2', '2026-12-13', 6.8));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../data/api', () => ({ deleteRow: vi.fn(), restoreRow: vi.fn() }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

test('a period keeps only its deals and totals them', () => {
  render(<DealsTable onEdit={() => {}} period={{ kind: 'range', from: '2026-12-13', to: '2026-12-13' }} />);
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(1);
  expect(document.querySelector('#dtab tfoot')).toHaveTextContent('€6.80');
});

test('the table has its own period filter, all time by default', async () => {
  render(<DealsTable onEdit={() => {}} />);
  const panel = screen.getByRole('heading', { name: 'All deals' }).closest('.pn') as HTMLElement;
  expect(within(panel).getByRole('button', { name: 'Period All time' })).toBeInTheDocument();
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(2);
  await userEvent.click(within(panel).getByRole('button', { name: 'Period All time' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('Pick a month…');
});
