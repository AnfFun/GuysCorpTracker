import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test } from 'vitest';
import { Dropdown } from './Dropdown';

const OPTS = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }, { value: 'c', label: 'Cherry' }];
function Host() {
  const [v, setV] = useState('a');
  return <><Dropdown label="Fruit" value={v} options={OPTS} onChange={setV} /><p>picked {v}</p></>;
}

test('a closed dropdown shows its label and the current choice', () => {
  render(<Host />);
  expect(screen.getByRole('button', { name: 'Fruit Apple' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

test('clicking opens the list; picking an option closes it', async () => {
  render(<Host />);
  await userEvent.click(screen.getByRole('button', { name: 'Fruit Apple' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Apple', 'Banana', 'Cherry']);
  expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.click(screen.getByRole('option', { name: 'Cherry' }));
  expect(screen.getByText('picked c')).toBeInTheDocument();
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

test('the keyboard works: arrows move, Enter picks, Escape closes', async () => {
  render(<Host />);
  screen.getByRole('button', { name: 'Fruit Apple' }).focus();
  await userEvent.keyboard('{ArrowDown}');
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(screen.getByText('picked b')).toBeInTheDocument();
  await userEvent.keyboard('{ArrowDown}{Escape}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Fruit Banana' })).toHaveFocus();
});

test('a click outside closes the list', async () => {
  render(<Host />);
  await userEvent.click(screen.getByRole('button', { name: 'Fruit Apple' }));
  await userEvent.click(screen.getByText('picked a'));
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});
