import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { addDays, kyivToday } from '../lib/dates';
import { PVE, PVP, baseData } from '../test/fixtures';
import { BotCards } from './BotCards';

const archiveBot = vi.fn();
const deleteBot = vi.fn();
const show = vi.fn();
let data = baseData();
vi.mock('../data/api', () => ({
  archiveBot: (...a: unknown[]) => archiveBot(...a),
  deleteBot: (...a: unknown[]) => deleteBot(...a),
  unarchiveBot: vi.fn(),
}));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

const today = kyivToday();
const entry = (bot: string, date: string) => ({ id: bot + date, bot_id: bot, date, gold_per_hour: 10, hours: 10, note: '', created_by: null, updated_by: null });

beforeEach(() => {
  data = baseData();
  archiveBot.mockReset().mockResolvedValue(undefined);
  deleteBot.mockReset();
  show.mockReset();
});

test('cards say whether each bot was logged today', () => {
  data.farm.push(entry(PVP, today), entry(PVE, addDays(today, -1)));
  render(<BotCards onLog={() => {}} onNewBot={() => {}} />);
  expect(screen.getByText('Logged today')).toBeInTheDocument();
  expect(screen.getByText('Last entry yesterday, none today')).toBeInTheDocument();
});

test('a bot with records is archived, not deleted', async () => {
  data.farm.push(entry(PVP, today));
  render(<BotCards onLog={() => {}} onNewBot={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Archive Alliance-PvP-Europe' }));
  expect(archiveBot).toHaveBeenCalledWith(PVP);
  expect(deleteBot).not.toHaveBeenCalled();
});

test('a refused delete shows why', async () => {
  deleteBot.mockRejectedValueOnce(new Error('This bot has entries or deals. Archive it instead.'));
  render(<BotCards onLog={() => {}} onNewBot={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delete Alliance-PvE-Europe' }));
  expect(show).toHaveBeenCalledWith('This bot has entries or deals. Archive it instead.');
});

test('a bot tag uses a text colour that reads on its own colour', () => {
  render(<BotCards onLog={() => {}} onNewBot={() => {}} />);
  expect(screen.getByText('PvP')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  expect(screen.getByText('PvE')).toHaveStyle({ color: 'rgb(23, 15, 16)' });
});
