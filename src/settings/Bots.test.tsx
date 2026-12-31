import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { PVE, PVP, baseData } from '../test/fixtures';
import { Bots } from './Bots';

const addBot = vi.fn(), archiveBot = vi.fn(), unarchiveBot = vi.fn(), deleteBot = vi.fn(), reload = vi.fn(), show = vi.fn();
let data = baseData();
vi.mock('../data/api', () => ({
  addBot: (...a: unknown[]) => addBot(...a),
  archiveBot: (...a: unknown[]) => archiveBot(...a),
  unarchiveBot: (...a: unknown[]) => unarchiveBot(...a),
  deleteBot: (...a: unknown[]) => deleteBot(...a),
}));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

beforeEach(() => {
  data = baseData();
  addBot.mockReset().mockResolvedValue({ id: 'new', name: 'Horde-PvP-Europe' });
  for (const f of [archiveBot, unarchiveBot, deleteBot, reload]) f.mockReset().mockResolvedValue(undefined);
  show.mockReset();
});

test('lists the bots that deals can be entered for, without the archived ones', () => {
  data.bots[1].archived_at = '2026-12-20T10:00:00Z';
  render(<Bots />);
  expect(screen.getByText('Alliance-PvP-Europe')).toBeInTheDocument();
  expect(screen.queryByText('Alliance-PvE-Europe')).not.toBeInTheDocument();
});

test('a new bot goes on the line with the next colour, and Undo takes it away', async () => {
  render(<Bots />);
  await userEvent.click(screen.getByRole('button', { name: 'Add a bot' }));
  await userEvent.type(screen.getByLabelText('Server and faction'), ' Horde-PvP-Europe ');
  await userEvent.click(screen.getByRole('button', { name: 'Add bot' }));
  expect(addBot).toHaveBeenCalledWith({ line_id: 'line', name: 'Horde-PvP-Europe', vm: null, color: '#8f8197' });
  expect(reload).toHaveBeenCalled();
  // The form closes, ready for the next time.
  expect(screen.queryByLabelText('Server and faction')).not.toBeInTheDocument();
  await show.mock.calls[0][1]();
  expect(deleteBot).toHaveBeenCalledWith('new');
});

test('a bot without a name is not added', async () => {
  render(<Bots />);
  await userEvent.click(screen.getByRole('button', { name: 'Add a bot' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add bot' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter the server and faction.');
  expect(addBot).not.toHaveBeenCalled();
});

test('a bot is archived, so its deals stay, and Undo brings it back', async () => {
  render(<Bots />);
  await userEvent.click(screen.getByRole('button', { name: 'Archive Alliance-PvE-Europe' }));
  expect(archiveBot).toHaveBeenCalledWith(PVE);
  await show.mock.calls[0][1]();
  expect(unarchiveBot).toHaveBeenCalledWith(PVE);
  expect(archiveBot).not.toHaveBeenCalledWith(PVP);
});

test('a double press adds one bot', async () => {
  addBot.mockReturnValue(new Promise(() => {}));
  render(<Bots />);
  await userEvent.click(screen.getByRole('button', { name: 'Add a bot' }));
  await userEvent.type(screen.getByLabelText('Server and faction'), 'Horde-PvP-Europe');
  const form = screen.getByRole('button', { name: 'Add bot' }).closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(addBot).toHaveBeenCalledTimes(1);
});
