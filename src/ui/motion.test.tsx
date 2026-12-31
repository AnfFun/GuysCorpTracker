import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { moving } from '../test/motion';
import { calm, rise, useRoll } from './motion';

beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] }); });
afterEach(() => { vi.useRealTimers(); });

const Sum = ({ value }: { value: number }) => <b>{useRoll(value).toFixed(2)}</b>;
const shown = () => Number(screen.getByText(/\d/).textContent);
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

test('without motion a number is at once what it is', () => {
  expect(calm()).toBe(true);
  const { rerender } = render(<Sum value={10} />);
  rerender(<Sum value={35.5} />);
  expect(shown()).toBe(35.5);
  moving({ reduced: true });
  expect(calm()).toBe(true);
  rerender(<Sum value={12} />);
  expect(shown()).toBe(12);
});

test('a number that changes rolls to exactly the new one; the first is simply there', () => {
  moving();
  const { rerender } = render(<Sum value={10} />);
  expect(shown()).toBe(10);
  rerender(<Sum value={35.55} />);
  expect(shown()).toBe(10);
  pass(120);
  expect(shown()).toBeGreaterThan(10);
  expect(shown()).toBeLessThan(35.55);
  pass(1000);
  expect(shown()).toBe(35.55);
});

test('changed again on its way it goes on from what is on the screen', () => {
  moving();
  const { rerender } = render(<Sum value={0} />);
  rerender(<Sum value={100} />);
  pass(120);
  const half = shown();
  rerender(<Sum value={50} />);
  expect(shown()).toBe(half);
  pass(1000);
  expect(shown()).toBe(50);
});

test('with less motion things still fade in, but do not move', () => {
  const animate = moving({ reduced: true });
  render(<p ref={rise}>x</p>);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(animate.mock.calls[0][0])).toContain('opacity');
  expect(JSON.stringify(animate.mock.calls[0][0])).not.toContain('transform');
});
