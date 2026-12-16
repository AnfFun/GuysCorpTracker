import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { M, baseData, max } from '../test/fixtures';
import { ProfilePage } from './ProfilePage';

const changePassword = vi.fn();
const updateMyProfile = vi.fn();
const refreshMe = vi.fn();
vi.mock('../data/api', () => ({
  changePassword: (...a: unknown[]) => changePassword(...a),
  updateMyProfile: (...a: unknown[]) => updateMyProfile(...a),
}));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ me: max, session: { user: { email: 'max@test.local' } }, refreshMe, signOut: vi.fn() }),
}));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

beforeEach(() => {
  changePassword.mockReset().mockResolvedValue(undefined);
  updateMyProfile.mockReset().mockResolvedValue(undefined);
});

const page = () => render(<MemoryRouter><ProfilePage /></MemoryRouter>);

test('your own name and tax are editable, email and share are plain text', () => {
  page();
  expect(screen.getByLabelText('Display name')).toHaveValue('Max');
  expect(screen.getByLabelText('Tax, %')).toHaveValue('5');
  expect(screen.getByText('max@test.local')).toBeInTheDocument();
  expect(screen.getByText('25%')).toBeInTheDocument();
});

test('saving the profile sends name, initial and tax', async () => {
  page();
  const tax = screen.getByLabelText('Tax, %');
  await userEvent.clear(tax);
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  expect(updateMyProfile).toHaveBeenCalledWith(M, { display_name: 'Max', initial: 'M', tax_pct: null });
});

test('mismatched passwords are caught before sending', async () => {
  page();
  await userEvent.type(screen.getByLabelText('New password'), 'abcdefgh1');
  await userEvent.type(screen.getByLabelText('Repeat new password'), 'abcdefgh2');
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(screen.getByText("Passwords don't match.")).toBeInTheDocument();
  expect(changePassword).not.toHaveBeenCalled();
});
