import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Power } from './power';
import { PowerProvider, usePower } from './PowerProvider';

const loadPower = vi.fn();
vi.mock('./power', () => ({ loadPower: () => loadPower() }));
const p = (updatedAt: string): Power => ({ cuts: [], days: ['2026-12-28'], updatedAt, stale: false });
const Show = () => { const { power, failed } = usePower(); return <p>{power?.updatedAt ?? 'none'} {failed ? 'failed' : 'ok'}</p>; };
const minutes = (n: number) => act(async () => { await vi.advanceTimersByTimeAsync(n * 60000); });

beforeEach(() => { vi.useFakeTimers(); loadPower.mockReset(); });
afterEach(() => vi.useRealTimers());

test('asks again every few minutes and shows the new version', async () => {
  loadPower.mockResolvedValueOnce(p('15:49')).mockResolvedValue(p('19:27'));
  render(<PowerProvider><Show /></PowerProvider>);
  await minutes(0);
  expect(screen.getByText('15:49 ok')).toBeInTheDocument();
  await minutes(5);
  expect(screen.getByText('19:27 ok')).toBeInTheDocument();
});

test('keeps the last known schedule when a later check fails, and says so', async () => {
  loadPower.mockResolvedValueOnce(p('15:49')).mockRejectedValue(new Error('down'));
  render(<PowerProvider><Show /></PowerProvider>);
  await minutes(5);
  expect(screen.getByText('15:49 failed')).toBeInTheDocument();
});
