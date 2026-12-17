import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { DatePicker } from './DatePicker';
import { MonthPicker } from './MonthPicker';

test('the month picker shows the month and opens a year of months', async () => {
  render(<MonthPicker label="Month" value="2026-11" max="2026-12" onChange={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Month Nov 2026' }));
  expect(screen.getByText('2026')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^\w{3} 2026$/ })).toHaveLength(12);
  expect(screen.getByRole('button', { name: 'Nov 2026' })).toHaveAttribute('aria-pressed', 'true');
});

test('months after the last allowed one cannot be picked', async () => {
  render(<MonthPicker label="Month" value="2026-11" max="2026-11" onChange={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Month Nov 2026' }));
  expect(screen.getByRole('button', { name: 'Dec 2026' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Next year' })).toBeDisabled();
});

test('going back a year and picking a month', async () => {
  const onChange = vi.fn();
  render(<MonthPicker label="Month" value="2026-11" max="2026-12" onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'Month Nov 2026' }));
  await userEvent.click(screen.getByRole('button', { name: 'Previous year' }));
  await userEvent.click(screen.getByRole('button', { name: 'Mar 2025' }));
  expect(onChange).toHaveBeenCalledWith('2025-03');
  expect(screen.queryByText('2025')).not.toBeInTheDocument();
});

test('the date picker opens on the latest month and picks a day', async () => {
  const onChange = vi.fn();
  render(<DatePicker label="From" value="" max="2026-12-17" onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'From Any day' }));
  expect(screen.getByText('Dec 2026')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '18 Dec 2026' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: '5 Dec 2026' }));
  expect(onChange).toHaveBeenCalledWith('2026-12-05');
});

test('weeks start on Monday', async () => {
  render(<DatePicker label="From" value="2026-12-05" max="2026-12-17" onChange={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'From 5 Dec 2026' }));
  // 1 Dec 2026 is a Tuesday: the second column.
  expect(screen.getByRole('button', { name: '1 Dec 2026' })).toHaveStyle({ gridColumnStart: '2' });
  expect(screen.getByRole('button', { name: '5 Dec 2026' })).toHaveAttribute('aria-pressed', 'true');
});

test('going to the month before, and clearing the date', async () => {
  const onChange = vi.fn();
  render(<DatePicker label="To" value="2026-12-05" max="2026-12-17" onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: 'To 5 Dec 2026' }));
  await userEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByText('Nov 2026')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(onChange).toHaveBeenCalledWith('');
});
