import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { max } from '../test/fixtures';
import { Assistant } from './Assistant';
import { kyivToday } from '../lib/dates';
import { markSeen } from './seen';

// Last week's summary has been told already.
beforeEach(() => markSeen(max.id, kyivToday()));

vi.mock('./probe', () => ({ probe: async () => 'v1' }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));
// The site was deployed anew while this tab lay open: the file of the chat is no longer there.
vi.mock('./Chat', () => { throw new TypeError('Failed to fetch dynamically imported module'); });

test('a chat that cannot be loaded says so and leaves the page alone', async () => {
  render(<><p>the page</p><Assistant /></>);
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant' }));
  expect(await screen.findByText("The chat didn't load. Reload the page.")).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  expect(screen.getByText('the page')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.getByText("The chat didn't load. Reload the page.")).not.toBeVisible();
});
