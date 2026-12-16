import { expect, test, vi } from 'vitest';
import { fetchAll } from './paging';

test('fetchAll keeps asking for pages until a short page comes back', async () => {
  const rows = Array.from({ length: 1003 }, (_, i) => ({ i }));
  const page = vi.fn((from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }));
  const all = await fetchAll(page, 1000);
  expect(all).toHaveLength(1003);
  expect(page.mock.calls).toEqual([[0, 999], [1000, 1999]]);
});

test('fetchAll passes a database error on', async () => {
  const page = () => Promise.resolve({ data: null, error: { message: 'boom', code: 'XX000' } });
  await expect(fetchAll(page)).rejects.toThrow('boom');
});
