import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { kyivToday } from '../lib/dates';
import { dm, dmy } from '../lib/format';
import { PVE, PVP, baseData } from '../test/fixtures';
import { optionsOf, pickOption } from '../test/ui';
import { EntryForm } from './EntryForm';

const saveFarmEntry = vi.fn();
let data = baseData();
vi.mock('../data/api', () => ({ saveFarmEntry: (...a: unknown[]) => saveFarmEntry(...a) }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

const today = kyivToday();
beforeEach(() => {
  data = baseData();
  saveFarmEntry.mockReset().mockResolvedValue({});
});

test('picking a bot that already has an entry today switches to editing it', async () => {
  data.farm.push({ id: 'f1', bot_id: PVP, date: today, gold_per_hour: 10.5, hours: 12, note: 'n', created_by: null, updated_by: null });
  render(<EntryForm focus={null} />);
  await pickOption('Bot', 'Alliance-PvP-Europe');
  expect(screen.getByRole('heading', { name: `Editing entry for ${dm(today)}` })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Update entry' })).toBeInTheDocument();
  expect(screen.getByLabelText('Gold per hour')).toHaveValue('10.5');
});

test('more than 24 hours is refused', async () => {
  render(<EntryForm focus={null} />);
  await userEvent.type(screen.getByLabelText('Gold per hour'), '10');
  await userEvent.type(screen.getByLabelText('Hours'), '25');
  await userEvent.click(screen.getByRole('button', { name: 'Save entry' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Both numbers must be 0 or more, hours up to 24.');
  expect(saveFarmEntry).not.toHaveBeenCalled();
});

test('a decimal comma is saved as a number', async () => {
  render(<EntryForm focus={null} />);
  await pickOption('Bot', 'Alliance-PvE-Europe');
  await userEvent.type(screen.getByLabelText('Gold per hour'), '3,4');
  await userEvent.type(screen.getByLabelText('Hours'), '7');
  await userEvent.click(screen.getByRole('button', { name: 'Save entry' }));
  expect(saveFarmEntry).toHaveBeenCalledWith({ bot_id: PVE, date: today, gold_per_hour: 3.4, hours: 7, note: '' });
});

test('archived bots are not offered', async () => {
  data.bots[1] = { ...data.bots[1], archived_at: '2026-12-01T00:00:00Z' };
  render(<EntryForm focus={null} />);
  expect(await optionsOf('Bot')).toEqual(['Alliance-PvP-Europe']);
});

test('the entry form uses no system select or date field', () => {
  const { container } = render(<EntryForm focus={null} />);
  expect(container.querySelectorAll('select, input[type=date]')).toHaveLength(0);
});

test('the date is picked from the calendar', async () => {
  render(<EntryForm focus={null} />);
  await userEvent.click(screen.getByRole('button', { name: `Date ${dmy(today)}` }));
  expect(screen.getByRole('button', { name: dmy(today) })).toHaveAttribute('aria-pressed', 'true');
});

test('the preview shows the gold earned and no euro estimate', async () => {
  render(<EntryForm focus={null} />);
  await userEvent.type(screen.getByLabelText('Gold per hour'), '10');
  await userEvent.type(screen.getByLabelText('Hours'), '12');
  expect(screen.getByText('≈ Gold earned')).toBeInTheDocument();
  expect(screen.queryByText('≈ In euro')).not.toBeInTheDocument();
});
