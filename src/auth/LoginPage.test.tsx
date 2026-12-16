import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, test, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const signIn = vi.fn();
vi.mock('./AuthProvider', () => ({ useAuth: () => ({ session: null, me: null, signIn, signOut: vi.fn() }) }));

test('wrong credentials show a message and keep the email', async () => {
  signIn.mockRejectedValueOnce(new Error('Invalid login credentials'));
  render(<MemoryRouter><LoginPage /></MemoryRouter>);
  await userEvent.type(screen.getByLabelText('Email'), 'max@test.local');
  await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument();
  expect(screen.getByLabelText('Email')).toHaveValue('max@test.local');
  expect(signIn).toHaveBeenCalledWith('max@test.local', 'wrong-password');
});

test('signing in opens the dashboard', async () => {
  signIn.mockResolvedValueOnce(undefined);
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
        <Route path="/farm" element={<p>Farm page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await userEvent.type(screen.getByLabelText('Email'), 'max@test.local');
  await userEvent.type(screen.getByLabelText('Password'), 'a-password');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
});
