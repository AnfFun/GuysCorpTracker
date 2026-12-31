import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { PVP, V, baseData } from '../test/fixtures';
import { DealsPeriod } from './DealsPeriod';

const data: AllData = baseData();
data.deals.push(
  { id: 'a', bot_id: PVP, occurred_at: '2026-12-02T10:00:00Z', gold_qty: 1000, amount_eur: 100, status: 'done', source: 'manual', platform: 'g2g', created_by: V },
  { id: 'b', bot_id: PVP, occurred_at: '2026-11-10T10:00:00Z', gold_qty: 500, amount_eur: 60, status: 'done', source: 'manual', platform: 'g2g', created_by: V },
);
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));

test('the period panel sums what was earned and sold in the period', () => {
  render(<DealsPeriod period={{ kind: 'month', month: '2026-12' }} onChange={() => {}} />);
  expect(screen.getByTestId('period-sum')).toHaveTextContent('Earned€100.00Sold1,000gDeals1');
  expect(screen.queryByText('Per 1g')).not.toBeInTheDocument();
});

test('all time sums everything', () => {
  render(<DealsPeriod period={{ kind: 'all' }} onChange={() => {}} />);
  expect(screen.getByTestId('period-sum')).toHaveTextContent('Earned€160.00Sold1,500gDeals2');
});

test('a fourth tile shows euros earned per day of the period, counted up to today', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
  const { rerender } = render(<DealsPeriod period={{ kind: 'month', month: '2026-12' }} onChange={() => {}} />);
  expect(screen.getByTestId('period-sum')).toHaveTextContent('Avg per day€5.00'); // €100 over 1–20 Dec
  rerender(<DealsPeriod period={{ kind: 'month', month: '2026-11' }} onChange={() => {}} />);
  expect(screen.getByTestId('period-sum')).toHaveTextContent('Avg per day€2.00'); // €60 over 30 days
  vi.useRealTimers();
});
