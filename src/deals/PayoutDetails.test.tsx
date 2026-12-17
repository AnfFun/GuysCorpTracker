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

test("the split is of what is left after G2G's withdrawal fee", () => {
  const po2: Payout = { id: 'po2', date: '2026-12-17', amount_eur: 300, fee_pct: 2.99, fee_fixed_eur: 2.99, note: '', created_by: V };
  data.payouts = [po2];
  data.expenses = [{ id: 'x2', date: '2026-12-17', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: 'po2', created_by: M }];
  render(<PayoutDetails payout={po2} onClose={() => {}} />);
  expect(screen.getByText('€300.00 withdrawn · fee €11.96 (2.99% + €2.99) · €288.04 received')).toBeInTheDocument();
  expect(row('Vlad')).toEqual(['Vlad 50%', '€134.02', ['Share of profit €144.02', 'Max: Bot subscription −€10.00']]);
  expect(row('Max')).toEqual(['Max 25%', '€87.01', ['Share of profit €72.01', 'Max: Bot subscription −€5.00', 'Investment back: Bot subscription +€20.00']]);
  expect(row('Bogdan')).toEqual(['Bogdan 25%', '€67.01', ['Share of profit €72.01', 'Max: Bot subscription −€5.00']]);
});
