import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { B, M, V, baseData, max, vlad } from '../test/fixtures';
import { SettingsDialog } from './SettingsDialog';

const setShares = vi.fn();
const reload = vi.fn();
let data = baseData();
let me = vlad;
vi.mock('../data/api', () => ({ setShares: (...a: unknown[]) => setShares(...a) }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me }) }));

beforeEach(() => {
  data = baseData();
  me = vlad;
  setShares.mockReset().mockResolvedValue(undefined);
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

async function setShare(name: string, v: string) {
  const input = screen.getByLabelText(name);
  await userEvent.clear(input);
  await userEvent.type(input, v);
}

test('shares that do not add up to 100 cannot be saved', async () => {
  render(<SettingsDialog open onClose={() => {}} />);
  await setShare('Bogdan', '20');
  expect(screen.getByText('Total: 95% (must be 100%)')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  expect(setShares).not.toHaveBeenCalled();
});

test('new shares are saved for all three partners', async () => {
  render(<SettingsDialog open onClose={() => {}} />);
  await setShare('Vlad', '40');
  await setShare('Max', '30');
  await setShare('Bogdan', '30');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(setShares).toHaveBeenCalledWith(expect.arrayContaining([
    { profile_id: V, pct: 40 }, { profile_id: M, pct: 30 }, { profile_id: B, pct: 30 },
  ]));
  expect(reload).toHaveBeenCalled();
});

test('the current period and earlier ones are shown', () => {
  data.periods.push({ id: 'p2', starts_on: '2026-12-10', parts: { [V]: 40, [M]: 30, [B]: 30 } });
  render(<SettingsDialog open onClose={() => {}} />);
  expect(screen.getByText('Current shares since 10 Dec 2026')).toBeInTheDocument();
  expect(screen.getByText('From 1 Jan 2026: Vlad 50%, Max 25%, Bogdan 25%')).toBeInTheDocument();
});

test('a partner who is not the owner sees the shares but cannot change them', () => {
  me = max;
  render(<SettingsDialog open onClose={() => {}} />);
  expect(screen.getByLabelText('Vlad')).toHaveValue('50');
  for (const name of ['Vlad', 'Max', 'Bogdan']) expect(screen.getByLabelText(name)).toHaveAttribute('readonly');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  expect(screen.getByText('Only Vlad can change shares.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
});

test('shares are kept to hundredths of a percent, so 33.333 + 33.333 + 33.334 cannot be saved as 99.99%', async () => {
  render(<SettingsDialog open onClose={() => {}} />);
  await setShare('Vlad', '33.333');
  await setShare('Max', '33.333');
  await setShare('Bogdan', '33.334');
  expect(screen.getByText('Use at most two decimals, like 33.33')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('shares with two decimals that add up to 100 are saved as typed', async () => {
  render(<SettingsDialog open onClose={() => {}} />);
  await setShare('Vlad', '33.34');
  await setShare('Max', '33.33');
  await setShare('Bogdan', '33.33');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(setShares).toHaveBeenCalledWith(expect.arrayContaining([
    { profile_id: V, pct: 33.34 }, { profile_id: M, pct: 33.33 }, { profile_id: B, pct: 33.33 },
  ]));
});
