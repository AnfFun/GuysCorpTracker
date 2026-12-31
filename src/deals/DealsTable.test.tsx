import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import type { Platform, Profile } from '../lib/types';
import { PVP, V, baseData, max, vlad } from '../test/fixtures';
import { optionsOf, pickOption } from '../test/ui';
import { DealsTable } from './DealsTable';

const data: AllData = baseData();
const deal = (id: string, date: string, amt: number, platform: Platform = 'g2g') => ({ id, bot_id: PVP, occurred_at: `${date}T10:00:00Z`, gold_qty: 100, amount_eur: amt, status: 'done' as const, source: 'manual' as const, platform, created_by: V });
data.deals.push(deal('d1', '2026-12-12', 11), deal('d2', '2026-12-13', 6.8, 'eldorado'));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../data/api', () => ({ deleteRow: vi.fn(), restoreRow: vi.fn() }));
let me: Profile = max;
beforeEach(() => { me = max; });
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

test('a period keeps only its deals and totals them', () => {
  render(<DealsTable onEdit={() => {}} period={{ kind: 'range', from: '2026-12-13', to: '2026-12-13' }} />);
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(1);
  expect(document.querySelector('#dtab tfoot')).toHaveTextContent('€6.80');
});

test('the table has its own period filter, all time by default', async () => {
  render(<DealsTable onEdit={() => {}} />);
  const panel = screen.getByRole('heading', { name: 'All deals' }).closest('.pn') as HTMLElement;
  expect(within(panel).getByRole('button', { name: 'Period All time' })).toBeInTheDocument();
  expect(document.querySelectorAll('#dtab tbody tr')).toHaveLength(2);
  await userEvent.click(within(panel).getByRole('button', { name: 'Period All time' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('Pick a month…');
});

const rows = () => [...document.querySelectorAll('#dtab tbody tr')].map((r) => r.textContent);
const total = () => document.querySelector('#dtab tfoot')!.textContent;
const shown = (label: string, value: string) => screen.getByRole('button', { name: `${label} ${value}` });

test('each deal names its platform, and the platform filter keeps and totals only its deals', async () => {
  render(<DealsTable onEdit={() => {}} />);
  expect(shown('Platform', 'All platforms')).toBeInTheDocument();
  expect(rows()).toEqual([expect.stringContaining('Eldorado'), expect.stringContaining('G2G')]);
  await pickOption('Platform', 'Eldorado');
  expect(rows()).toEqual([expect.stringContaining('€6.80')]);
  expect(total()).toContain('€6.80');
  await pickOption('Platform', 'G2G');
  expect(rows()).toEqual([expect.stringContaining('€11.00')]);
  await pickOption('Platform', 'All platforms');
  expect(rows()).toHaveLength(2);
  expect(total()).toContain('€17.80');
});

test('the platform filter works together with the server and the period', async () => {
  render(<DealsTable onEdit={() => {}} period={{ kind: 'range', from: '2026-12-12', to: '2026-12-12' }} />);
  await pickOption('Platform', 'G2G');
  expect(rows()).toEqual([expect.stringContaining('€11.00')]);
  await pickOption('Server', 'EU-PVE-Alliance');
  expect(rows()).toEqual(['No deals yet']);
  await pickOption('Server', 'All servers');
  await pickOption('Platform', 'Eldorado');
  expect(rows()).toEqual(['No deals yet']);
  expect(total()).toContain('€0.00');
});

test('the filters are three lists, with every server and platform to pick', async () => {
  render(<DealsTable onEdit={() => {}} />);
  expect(await optionsOf('Server')).toEqual(['All servers', 'EU-PVP-Alliance', 'EU-PVE-Alliance']);
  expect(await optionsOf('Platform')).toEqual(['All platforms', 'G2G', 'Eldorado']);
});

test('a deal entered by hand carries no mark of its own: they all are', () => {
  render(<DealsTable onEdit={() => {}} />);
  expect(screen.queryByText('manual')).not.toBeInTheDocument();
});

test('each deal and the total show the share of whoever is looking', async () => {
  const { unmount } = render(<DealsTable onEdit={() => {}} />);
  expect(rows()).toEqual([expect.stringContaining('€6.80your share €1.70'), expect.stringContaining('€11.00your share €2.75')]);
  expect(total()).toContain('€17.80your share €4.45');
  await pickOption('Platform', 'Eldorado');
  expect(total()).toContain('€6.80your share €1.70');
  unmount();
  me = vlad;
  render(<DealsTable onEdit={() => {}} />);
  expect(rows()[1]).toContain('€11.00your share €5.50');
  expect(total()).toContain('€17.80your share €8.90');
});
