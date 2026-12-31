import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { DataProvider, useData } from './DataProvider';
import * as api from './api';

vi.mock('./api', () => ({ loadAll: vi.fn() }));
const loadAll = vi.mocked(api.loadAll);

const empty: api.AllData = { profiles: [], lines: [], bots: [], deals: [], expenses: [], payouts: [], periods: [], bookings: [] };

function Probe() {
  const { data } = useData();
  return <p>{data ? `bots: ${data.bots.length}` : 'no data'}</p>;
}

beforeEach(() => loadAll.mockReset());

test('an unreachable database shows a retry instead of a blank page', async () => {
  loadAll.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce(empty);
  render(<DataProvider><Probe /></DataProvider>);
  expect(await screen.findByText("Couldn't load data.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('bots: 0')).toBeInTheDocument();
  expect(loadAll).toHaveBeenCalledTimes(2);
});

test('data reloads when the tab becomes visible again', async () => {
  loadAll.mockResolvedValue(empty);
  render(<DataProvider><Probe /></DataProvider>);
  await screen.findByText('bots: 0');
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(loadAll).toHaveBeenCalledTimes(2));
});

test('reload gives the new data, and null when loading fails while the old data stays on the page', async () => {
  const bot = { id: 'b', line_id: 'l', name: 'Bot', vm: null, color: '#fff', archived_at: null, created_by: null };
  const later = { ...empty, bots: [bot] };
  loadAll.mockResolvedValueOnce(empty).mockResolvedValueOnce(later).mockRejectedValueOnce(new Error('Failed to fetch'));
  let reload!: () => Promise<api.AllData | null>;
  function Grab() { reload = useData().reload; return <Probe />; }
  render(<DataProvider><Grab /></DataProvider>);
  await screen.findByText('bots: 0');
  let got: api.AllData | null = null;
  await act(async () => { got = await reload(); });
  expect(got).toBe(later);
  expect(screen.getByText('bots: 1')).toBeInTheDocument();
  await act(async () => { got = await reload(); });
  expect(got).toBeNull();
  expect(screen.getByText('bots: 1')).toBeInTheDocument();
});
