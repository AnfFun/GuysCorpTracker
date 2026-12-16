import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { PVP, V, baseData } from '../test/fixtures';
import { DealsByMonth } from './DealsByMonth';

const data: AllData = baseData();
data.deals.push(
  { id: 'a', bot_id: PVP, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 1000, amount_eur: 100, status: 'done', source: 'manual', created_by: V },
  { id: 'b', bot_id: PVP, occurred_at: '2026-11-10T10:00:00Z', gold_qty: 500, amount_eur: 60, status: 'done', source: 'manual', created_by: V },
);
data.payouts.push({ id: 'p', date: '2026-12-15', amount_eur: 150, fee_pct: null, fee_fixed_eur: null, note: '', created_by: V });
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));

const cells = (month: string) => [...screen.getByText(month).closest('tr')!.querySelectorAll('td')].map((td) => td.textContent);

test('each month shows deals, gold sold, euros earned, price per 1g and payouts, newest first', () => {
  render(<DealsByMonth onPick={() => {}} />);
  expect(cells('Dec 2026')).toEqual(['Dec 2026', '1', '1,000g', '€100.00', '€0.10', '€150.00']);
  expect(cells('Nov 2026')).toEqual(['Nov 2026', '1', '500g', '€60.00', '€0.12', '—']);
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => r.querySelector('td')!.textContent);
  expect(rows).toEqual(['Dec 2026', 'Nov 2026']);
});

test('tapping a month picks it as the period', async () => {
  const onPick = vi.fn();
  render(<DealsByMonth onPick={onPick} />);
  await userEvent.click(screen.getByText('Nov 2026'));
  expect(onPick).toHaveBeenCalledWith('2026-11');
});
