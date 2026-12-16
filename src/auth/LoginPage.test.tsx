import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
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
