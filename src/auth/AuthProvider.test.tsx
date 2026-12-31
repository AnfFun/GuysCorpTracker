import 'fake-indexeddb/auto';
import { act, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { loadChat, saveChat } from '../assistant/store';
import { AuthProvider, useAuth } from './AuthProvider';

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'max' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({}),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  },
}));

test('signing out takes the chat with the assistant off this computer, which others use too', async () => {
  await saveChat('max', { version: 'v', savedAt: Date.now(), messages: [], items: [], tokens: 0 });
  const Out = () => { const { session, signOut } = useAuth(); return session ? <button type="button" onClick={() => void signOut()}>out</button> : null; };
  render(<AuthProvider><Out /></AuthProvider>);
  const button = await screen.findByRole('button', { name: 'out' });
  expect(await loadChat('max', 'v', Date.now())).not.toBeNull();
  await act(async () => button.click());
  await vi.waitFor(async () => expect(await loadChat('max', 'v', Date.now())).toBeNull());
});
