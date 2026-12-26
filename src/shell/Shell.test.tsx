import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import { baseData } from '../test/fixtures';
import { Shell } from './Shell';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: baseData().profiles[0], signOut: vi.fn() }) }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
vi.mock('../settings/SettingsDialog', () => ({ SettingsDialog: () => null }));

const stations = (path: string) => {
  const { unmount } = render(<MemoryRouter initialEntries={[path]}><Shell>x</Shell></MemoryRouter>);
  const rail = within(screen.getByRole('complementary', { name: 'Network' }));
  const out = {
    line: rail.getAllByRole('link').find((a) => a.getAttribute('aria-current') === 'true')?.querySelector('b')?.textContent,
    stops: within(rail.getByRole('list')).getAllByRole('link').map((a) => a.textContent),
    bar: within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link').map((a) => a.textContent),
  };
  unmount();
  return out;
};

test('each line shows its own stations, and the phone bar has a way to the other line', () => {
  expect(stations('/farm')).toEqual({ line: 'WoWForever', stops: ['Dashboard', 'Gold farm', 'G2G deals'], bar: ['Dashboard', 'Farm', 'Deals', 'Auto'] });
  expect(stations('/transfer')).toEqual({ line: 'Automatisation', stops: ['AH batch helper', 'Scripts', 'File transfer'], bar: ['Batches', 'Scripts', 'Files', 'WoW'] });
  expect(stations('/ah-batch').line).toBe('Automatisation');
  expect(stations('/scripts').line).toBe('Automatisation');
});

test('Automatisation opens on the batch helper', () => {
  render(<MemoryRouter initialEntries={['/farm']}><Shell>x</Shell></MemoryRouter>);
  expect(screen.getByRole('link', { name: /^Automatisation/ })).toHaveAttribute('href', '/ah-batch');
  expect(screen.getByRole('link', { name: 'Line Automatisation' })).toHaveAttribute('href', '/ah-batch');
});
