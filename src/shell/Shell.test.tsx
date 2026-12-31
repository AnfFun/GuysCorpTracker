import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { baseData } from '../test/fixtures';
import { moving } from '../test/motion';
import { Shell } from './Shell';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: baseData().profiles[0], signOut: vi.fn() }) }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
vi.mock('../assistant/Assistant', () => ({ Assistant: () => null }));
vi.mock('../settings/SettingsDialog', () => ({ SettingsDialog: () => null }));

beforeEach(() => localStorage.clear());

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
  expect(stations('/computer')).toEqual({ line: 'WoWForever', stops: ['Dashboard', 'Deals', 'Computer'], bar: ['Dashboard', 'Deals', 'Computer', 'Auto'] });
  expect(stations('/transfer')).toEqual({ line: 'Automatisation', stops: ['AH batch helper', 'Scripts', 'File transfer'], bar: ['Batches', 'Scripts', 'Files', 'WoW'] });
  expect(stations('/ah-batch').line).toBe('Automatisation');
  expect(stations('/scripts').line).toBe('Automatisation');
});

test('Automatisation opens on the batch helper', () => {
  render(<MemoryRouter initialEntries={['/deals']}><Shell>x</Shell></MemoryRouter>);
  expect(screen.getByRole('link', { name: /^Automatisation/ })).toHaveAttribute('href', '/ah-batch');
  expect(screen.getByRole('link', { name: 'Line Automatisation' })).toHaveAttribute('href', '/ah-batch');
});

test('the side panel folds into icons with names, and stays folded on the next page', async () => {
  const page = (path: string) => render(<MemoryRouter initialEntries={[path]}><Shell>x</Shell></MemoryRouter>);
  const { container, unmount } = page('/scripts');
  const button = screen.getByRole('button', { name: 'Side panel' });
  expect(button).toHaveAttribute('aria-expanded', 'true');
  await userEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(container.querySelector('.app')).toHaveClass('mini');
  expect(within(screen.getByRole('complementary')).getByTitle('File transfer')).toHaveAttribute('href', '/transfer');
  unmount();
  expect(page('/deals').container.querySelector('.app')).toHaveClass('mini');
  await userEvent.click(screen.getByRole('button', { name: 'Side panel' }));
  expect(localStorage.getItem('rail')).toBe('full');
});

test('the mark of the open page travels to it from the last one, and the page comes from that side', async () => {
  const animate = moving();
  // jsdom lays nothing out: the stations are 48px apart, in the order they stand.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = [...document.querySelectorAll('.stns a')].indexOf(this as HTMLAnchorElement);
    return { left: 0, top: i < 0 ? 0 : 48 * i, width: 20, height: 20 } as DOMRect;
  });
  render(<MemoryRouter initialEntries={['/dashboard']}><Shell>x</Shell></MemoryRouter>);
  const way = () => screen.getByRole('main').style.getPropertyValue('--way');
  const go = (name: string) => userEvent.click(within(screen.getByRole('complementary')).getByRole('link', { name }));
  const trip = () => animate.mock.calls.filter(([, o]) => o.pseudoElement === '::before').at(-1)?.[0][0].transform;
  expect(way()).toBe('0');
  expect(animate).not.toHaveBeenCalled();
  await go('Computer');
  expect(way()).toBe('1');
  expect(trip()).toBe('translate(0px,-96px)');
  await go('Deals');
  expect(way()).toBe('-1');
  expect(trip()).toBe('translate(0px,48px)');
  // Another line has its own stations: nothing travels between them.
  animate.mockClear();
  await userEvent.click(screen.getByRole('link', { name: /^Automatisation/ }));
  expect(animate).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});
