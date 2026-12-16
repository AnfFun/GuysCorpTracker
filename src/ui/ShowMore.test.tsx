import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test } from 'vitest';
import { ShowMore, useShowMore } from './ShowMore';

function List({ count }: { count: number }) {
  const [filter, setFilter] = useState('a');
  const rows = Array.from({ length: count }, (_, i) => `${filter}${i + 1}`);
  const page = useShowMore(rows, filter);
  return (
    <>
      <button type="button" onClick={() => setFilter('b')}>Filter</button>
      <ul>{page.visible.map((r) => <li key={r}>{r}</li>)}</ul>
      <ShowMore {...page} />
    </>
  );
}

test('a long list shows 10 rows, then 10 more per click until all are shown', async () => {
  render(<List count={25} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(10);
  await userEvent.click(screen.getByRole('button', { name: 'Show 10 more (15 left)' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(20);
  await userEvent.click(screen.getByRole('button', { name: 'Show 5 more (5 left)' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(25);
  expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
});

test('a short list has no Show more button', () => {
  render(<List count={10} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(10);
  expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
});

test('changing the filter starts again from 10 rows', async () => {
  render(<List count={25} />);
  await userEvent.click(screen.getByRole('button', { name: /more/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Filter' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(10);
});
