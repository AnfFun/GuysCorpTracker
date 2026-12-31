import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { deal, expense, payout, world } from '../test/assistant';
import { PVE, max } from '../test/fixtures';
import { pickOption } from '../test/ui';
import { DealsPage } from './DealsPage';

let data: AllData;
const show = vi.fn();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../data/api', () => ({}));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

/** What was brought into view, one after another. */
let seen: Element[];
beforeEach(() => {
  show.mockReset();
  seen = [];
  Element.prototype.scrollIntoView = function (this: Element) { seen.push(this); };
  data = world();
  data.deals = Array.from({ length: 30 }, (_, i) => deal({ id: `x${i}`, amount_eur: 100 + i, occurred_at: `2026-12-${String(30 - i).padStart(2, '0')}T10:00:00Z` }));
});

const ui = (at: string, links: string[] = []) => <MemoryRouter initialEntries={[at]}>{links.map((l) => <Link key={l} to={l}>{l}</Link>)}<DealsPage /></MemoryRouter>;
const page = (at: string, ...links: string[]) => render(ui(at, links));
const marked = () => document.querySelectorAll('tr.here');

test('a link to a deal shows its row, however far down the list it is', () => {
  page('/deals?at=x17');
  expect(marked()).toHaveLength(1);
  expect(marked()[0].closest('table')).toHaveAttribute('id', 'dtab');
  expect(marked()[0]).toHaveTextContent('€117.00');
  expect(seen).toEqual([marked()[0]]);
  expect(marked()[0]).toHaveFocus();
});

test('without a link nothing is marked and nothing moves', () => {
  page('/deals');
  expect(marked()).toHaveLength(0);
  expect(seen).toEqual([]);
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(10);
});

test('a filter in the way of the deal is taken off', async () => {
  data.deals.push(deal({ id: 'pve', bot_id: PVE, platform: 'eldorado', amount_eur: 7 }));
  page('/deals', '/deals?at=x3', '/deals?at=pve');
  await pickOption('Platform', 'Eldorado');
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(1);
  // This one is in the list as it is: the filter stays.
  await userEvent.click(screen.getByRole('link', { name: '/deals?at=pve' }));
  expect(marked()[0]).toHaveTextContent('€7.00');
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(1);
  await userEvent.click(screen.getByRole('link', { name: '/deals?at=x3' }));
  expect(marked()[0]).toHaveTextContent('€103.00');
  expect(screen.getByRole('button', { name: 'Platform All platforms' })).toBeInTheDocument();
});

test('the same link again brings the row into view again', async () => {
  page('/deals?at=x17', '/deals?at=x17');
  await userEvent.click(screen.getByRole('link'));
  expect(seen).toHaveLength(2);
  expect(marked()).toHaveLength(1);
});

test('new data does not pull the page back to the row', async () => {
  const { rerender } = page('/deals?at=x17');
  data = { ...data, deals: [deal({ id: 'new', occurred_at: '2026-12-31T10:00:00Z' }), ...data.deals] };
  await act(async () => rerender(ui('/deals?at=x17')));
  expect(document.querySelector('#dtab')).toHaveTextContent('31 Dec');
  expect(marked()[0]).toHaveTextContent('€117.00');
  expect(seen).toHaveLength(1);
});

test('an expense and a payout are shown among the operations, whatever period was picked', async () => {
  data.expenses.push(expense({ id: 'old', date: '2026-10-05', amount_eur: 77 }));
  data.payouts.push(payout({ id: 'pay', date: '2026-10-06', amount_eur: 88 }));
  page('/deals', '/deals?at=old', '/deals?at=pay');
  await userEvent.click(screen.getAllByRole('button', { name: /^Period/ })[0]);
  await userEvent.click(screen.getByRole('option', { name: 'This month' }));
  await userEvent.click(screen.getByRole('link', { name: '/deals?at=old' }));
  expect(marked()).toHaveLength(1);
  expect(marked()[0].closest('table')).toHaveAttribute('id', 'ctab');
  expect(marked()[0]).toHaveTextContent('€77.00');
  await userEvent.click(screen.getByRole('link', { name: '/deals?at=pay' }));
  expect(marked()[0]).toHaveTextContent('€88.00');
  expect(show).not.toHaveBeenCalled();
});

test('a record deleted since is said to be gone', () => {
  page('/deals?at=nobody');
  expect(show).toHaveBeenCalledExactlyOnceWith('This record was deleted.');
  expect(marked()).toHaveLength(0);
});
