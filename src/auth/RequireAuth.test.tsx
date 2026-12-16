import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { max } from '../test/fixtures';
import { AuthProvider } from './AuthProvider';
import { RequireAuth } from './RequireAuth';

const maybeSingle = vi.fn();
const signOut = vi.fn();
vi.mock('../lib/supabase', () => ({
  configured: true,
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: { id: max.id } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: (...a: unknown[]) => signOut(...a),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  },
}));

beforeEach(() => {
  maybeSingle.mockReset();
  signOut.mockReset().mockResolvedValue({ error: null });
});

const page = () => render(
  <MemoryRouter><AuthProvider><RequireAuth><p>inside</p></RequireAuth></AuthProvider></MemoryRouter>,
);

test('an unreachable database is not mistaken for an account without access', async () => {
  maybeSingle
    .mockResolvedValueOnce({ data: null, error: { message: 'TypeError: Failed to fetch' } })
    .mockResolvedValueOnce({ data: max, error: null });
  page();
  expect(await screen.findByText("Couldn't load data.")).toBeInTheDocument();
  expect(screen.queryByText('This account has no access.')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('inside')).toBeInTheDocument();
});

test('signing out works offline because it only clears this device', async () => {
  maybeSingle.mockResolvedValueOnce({ data: null, error: null });
  page();
  expect(await screen.findByText('This account has no access.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
});
