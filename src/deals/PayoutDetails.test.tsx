import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Payout } from '../lib/types';
import { M, V, baseData } from '../test/fixtures';
import { PayoutDetails } from './PayoutDetails';

let data: AllData = baseData();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));

const po1: Payout = { id: 'po1', date: '2026-12-17', amount_eur: 35.6, note: 'Вивід за грудень', created_by: V };

beforeEach(() => {
  data = baseData();
  data.payouts.push(po1);
  data.expenses.push({ id: 'x1', date: '2026-12-17', amount_eur: 6, kind: 'sub', note: 'Підписка на WOW', paid_by: M, payout_id: 'po1', created_by: M });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

/** One partner's line: [name, what to send, how it is made up, one step a line]. */
const row = (name: string) => {
  const li = within(screen.getByRole('list', { name: 'Who gets what' })).getByText(name).closest('li')!;
  const steps = [...li.querySelectorAll('.steps div')].map((d) => `${d.querySelector('dt')!.textContent} ${d.querySelector('dd')!.textContent}`);
  return [li.querySelector('.payee')!.textContent, li.querySelector('.amt')!.textContent, steps];
};

test('a payout shows what each partner gets: share of profit, who each chipped in to and for what, investments back, and the total', () => {
  render(<PayoutDetails payout={po1} onClose={() => {}} />);
  expect(screen.getByRole('heading', { name: 'Payout · 17 Dec 2026' })).toBeInTheDocument();
  expect(screen.getByText('€35.60 withdrawn · Вивід за грудень')).toBeInTheDocument();
  expect(row('Vlad')).toEqual(['Vlad 50%', '€14.80', ['Share of profit €17.80', 'Max: Підписка на WOW −€3.00']]);
  expect(row('Max')).toEqual(['Max 25%', '€13.40', ['Share of profit €8.90', 'Max: Підписка на WOW −€1.50', 'Investment back: Підписка на WOW +€6.00']]);
  expect(row('Bogdan')).toEqual(['Bogdan 25%', '€7.40', ['Share of profit €8.90', 'Max: Підписка на WOW −€1.50']]);
  expect(screen.getByText('Investments returned: Max · Підписка на WOW €6.00')).toBeInTheDocument();
});

test('a payout that returned no investments says so', () => {
  data.expenses = [];
  render(<PayoutDetails payout={po1} onClose={() => {}} />);
  expect(row('Max')).toEqual(['Max 25%', '€8.90', ['Share of profit €8.90']]);
  expect(screen.getByText('No investments returned.')).toBeInTheDocument();
});

test('a payout that returns part of an Other expense counts only that part', () => {
  const po3: Payout = { id: 'po3', date: '2026-12-17', amount_eur: 300, note: '', created_by: V };
  data.payouts = [po3];
  data.expenses = [{ id: 'x3', date: '2026-12-10', amount_eur: 1000, kind: 'other', note: 'Computer', paid_by: V, payout_id: null, returns: [{ payout_id: 'po3', amount_eur: 200 }], created_by: V }];
  render(<PayoutDetails payout={po3} onClose={() => {}} />);
  expect(row('Vlad')).toEqual(['Vlad 50%', '€250.00', ['Share of profit €150.00', 'Vlad: Computer −€100.00', 'Investment back: Computer +€200.00']]);
  expect(row('Max')).toEqual(['Max 25%', '€25.00', ['Share of profit €75.00', 'Vlad: Computer −€50.00']]);
});
