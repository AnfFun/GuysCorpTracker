import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test } from 'vitest';
import { kyivToday } from '../lib/dates';
import type { Period } from '../lib/period';
import { PeriodPicker } from './PeriodPicker';

let last: Period = { kind: 'all' };
function Host({ week = false }: { week?: boolean }) {
  const [p, setP] = useState<Period>({ kind: 'all' });
  return <PeriodPicker value={p} week={week} onChange={(v) => { last = v; setP(v); }} />;
}

test('the period starts at all time and offers months and a date range', () => {
  render(<Host />);
  const select = screen.getByLabelText('Period');
  expect(select).toHaveValue('all');
  expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['All time', 'This month', 'Last month', 'Pick a month…', 'From – to…']);
});

test('gold farm also offers the last 7 days', () => {
  render(<Host week />);
  expect(within(screen.getByLabelText('Period')).getByRole('option', { name: 'Last 7 days' })).toBeInTheDocument();
});

test('picking a month shows a month field that starts on this month', async () => {
  render(<Host />);
  await userEvent.selectOptions(screen.getByLabelText('Period'), 'month');
  expect(last).toEqual({ kind: 'month', month: kyivToday().slice(0, 7) });
  expect(screen.getByLabelText('Month')).toHaveValue(kyivToday().slice(0, 7));
});

test('from – to shows two date fields', async () => {
  render(<Host />);
  await userEvent.selectOptions(screen.getByLabelText('Period'), 'range');
  expect(last).toEqual({ kind: 'range', from: '', to: '' });
  expect(screen.getByLabelText('From')).toBeInTheDocument();
  expect(screen.getByLabelText('To')).toBeInTheDocument();
});
