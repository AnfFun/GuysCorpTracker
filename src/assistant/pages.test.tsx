import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '../App';
import { M, baseData, max } from '../test/fixtures';
import { kyivToday } from '../lib/dates';
import { markSeen } from './seen';

// Last week's summary has been told already.
beforeEach(() => markSeen(M, kyivToday()));

vi.mock('../auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ session: { user: { id: M } }, me: max, meError: null, signOut: vi.fn() }),
}));
vi.mock('../data/api', async (real) => ({ ...(await real<typeof import('../data/api')>()), loadAll: async () => baseData() }));

test('the chat with the assistant stays open from one page to another', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/assistant') return new Response('{"version":"v1"}', { headers: { 'content-type': 'application/json' } });
    throw new Error('offline');
  }));
  render(<MemoryRouter initialEntries={['/deals']}><App /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant' }));
  await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'недописане');
  await userEvent.click(within(screen.getByRole('complementary', { name: 'Network' })).getByRole('link', { name: 'Computer' }));
  expect(await screen.findByRole('heading', { name: 'Computer' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('недописане');
  vi.unstubAllGlobals();
});
