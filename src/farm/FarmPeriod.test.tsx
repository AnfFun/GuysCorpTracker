import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { M, PVE, PVP, V, baseData } from '../test/fixtures';
import { FarmChart } from './FarmChart';
import { FarmByMonth } from './FarmByMonth';
import { FarmPeriod } from './FarmPeriod';
import { HistoryTable } from './HistoryTable';

const data: AllData = baseData();
const entry = (bot: string, date: string, gph: number, hrs: number) => ({ id: bot + date, bot_id: bot, date, gold_per_hour: gph, hours: hrs, note: '', created_by: M, updated_by: null });
data.farm.push(entry(PVP, '2026-11-02', 100, 10), entry(PVE, '2026-11-03', 50, 10), entry(PVP, '2026-10-30', 10, 5));
data.deals.push({ id: 'd', bot_id: PVP, occurred_at: '2026-11-05T10:00:00Z', gold_qty: 1000, amount_eur: 100, status: 'done', source: 'manual', created_by: V });
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../data/api', () => ({ deleteRow: vi.fn(), restoreRow: vi.fn() }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

test('the farm period panel sums gold, hours and gold per hour, values it at that period\'s price, and splits it by bot', () => {
  render(<FarmPeriod period={{ kind: 'month', month: '2026-11' }} onChange={() => {}} />);
  expect(screen.getByTestId('period-sum')).toHaveTextContent('Farmed1,500gHours20 hPer hour75 g/h≈ Value€150.00');
  expect(screen.getByText('Alliance PvP · 1,000g · 10 h')).toBeInTheDocument();
  expect(screen.getByText('Alliance PvE · 500g · 10 h')).toBeInTheDocument();
});

test('the chart shows every day of a picked month', () => {
  const { container } = render(<FarmChart range={{ from: '2026-11-01', to: '2026-11-30' }} />);
  expect(container.querySelectorAll('.chart .col')).toHaveLength(30);
});

test('the entry history keeps only the period', () => {
  render(<HistoryTable onEdit={() => {}} range={{ from: '2026-11-01', to: '2026-11-30' }} />);
  expect(document.querySelectorAll('#ftab tbody tr')).toHaveLength(2);
});

test('farm by month shows gold, hours, gold per hour and value, newest first', () => {
  render(<FarmByMonth onPick={() => {}} />);
  const cells = (m: string) => [...screen.getByText(m).closest('tr')!.querySelectorAll('td')].map((td) => td.textContent);
  expect(cells('Nov 2026')).toEqual(['Nov 2026', '1,500g', '20 h', '75 g/h', '€150.00']);
  expect(cells('Oct 2026')).toEqual(['Oct 2026', '50g', '5 h', '10 g/h', '—']);
});
