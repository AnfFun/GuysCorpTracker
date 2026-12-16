import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Payout } from '../lib/types';
import { M, V, baseData } from '../test/fixtures';
import { PayoutDetails } from './PayoutDetails';

let data: AllData = baseData();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));

const po1: Payout = { id: 'po1', date: '2026-12-17', amount_eur: 35.6, fee_pct: null, fee_fixed_eur: null, note: 'Вивід за грудень', created_by: V };

beforeEach(() => {
  data = baseData();
  data.payouts.push(po1);
  data.expenses.push({ id: 'x1', date: '2026-12-17', amount_eur: 6, kind: 'sub', note: 'Підписка на WOW', paid_by: M, payout_id: 'po1', created_by: M });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

/** One partner's line: [name, what to send, how it is made up]. */
const row = (name: string) => {
  const li = within(screen.getByRole('list', { name: 'Who gets what' })).getByText(name).closest('li')!;
  return [li.querySelector('.payee')!.textContent, li.querySelector('.amt')!.textContent, li.querySelector('small')!.textContent];
};

test('a payout shows what each partner gets: share of profit and investments apart, and the total', () => {
  render(<PayoutDetails payout={po1} onClose={() => {}} />);
  expect(screen.getByRole('heading', { name: 'Payout · 17 Dec 2026' })).toBeInTheDocument();
  expect(screen.getByText('€35.60 received · Вивід за грудень')).toBeInTheDocument();
  expect(row('Vlad')).toEqual(['Vlad 50%', '€14.80', 'share of profit €14.80']);
  expect(row('Max')).toEqual(['Max 25%', '€13.40', 'share of profit €7.40 · investments €6.00']);
  expect(row('Bogdan')).toEqual(['Bogdan 25%', '€7.40', 'share of profit €7.40']);
  expect(screen.getByText('Investments returned: Max · Підписка на WOW €6.00')).toBeInTheDocument();
});

test('a payout that returned no investments says so', () => {
  data.expenses = [];
  render(<PayoutDetails payout={po1} onClose={() => {}} />);
  expect(row('Max')).toEqual(['Max 25%', '€8.90', 'share of profit €8.90']);
  expect(screen.getByText('No investments returned.')).toBeInTheDocument();
});
