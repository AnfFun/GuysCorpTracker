import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test } from 'vitest';
import { kyivToday } from '../lib/dates';
import { monthLabel, type Period } from '../lib/period';
import { PeriodPicker } from './PeriodPicker';

let last: Period = { kind: 'all' };
function Host({ week = false }: { week?: boolean }) {
  const [p, setP] = useState<Period>({ kind: 'all' });
  return <PeriodPicker value={p} week={week} onChange={(v) => { last = v; setP(v); }} />;
}
const choose = async (option: string) => {
  await userEvent.click(screen.getByRole('button', { name: /^Period / }));
  await userEvent.click(screen.getByRole('option', { name: option }));
};

test('the period starts at all time and offers months and a date range', async () => {
  render(<Host />);
  await userEvent.click(screen.getByRole('button', { name: 'Period All time' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['All time', 'This month', 'Last month', 'Pick a month…', 'From – to…']);
});

test('gold farm also offers the last 7 days', async () => {
  render(<Host week />);
  await userEvent.click(screen.getByRole('button', { name: 'Period All time' }));
  expect(screen.getByRole('option', { name: 'Last 7 days' })).toBeInTheDocument();
});

test('picking a month shows a month picker that starts on this month', async () => {
  render(<Host />);
  await choose('Pick a month…');
  expect(last).toEqual({ kind: 'month', month: kyivToday().slice(0, 7) });
  expect(screen.getByRole('button', { name: `Month ${monthLabel(kyivToday().slice(0, 7))}` })).toBeInTheDocument();
});

test('from – to shows two date pickers', async () => {
  render(<Host />);
  await choose('From – to…');
  expect(last).toEqual({ kind: 'range', from: '', to: '' });
  expect(screen.getByRole('button', { name: 'From Any day' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'To Any day' })).toBeInTheDocument();
});

test('no system select or date fields are used', async () => {
  const { container } = render(<Host />);
  await choose('From – to…');
  expect(container.querySelectorAll('select, input')).toHaveLength(0);
});
