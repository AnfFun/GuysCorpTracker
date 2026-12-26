import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { SCRIPTS } from './scripts';
import { ScriptsPage } from './ScriptsPage';

const show = vi.fn();
const copyText = vi.hoisted(() => vi.fn());
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));
vi.mock('../transfer/clipboard', () => ({ copyText }));

beforeEach(() => {
  show.mockReset();
  copyText.mockReset().mockResolvedValue(undefined);
});
const copy = (title: string) => userEvent.click(screen.getByRole('button', { name: `Copy: ${title}` }));

test('every {field} in a text can be filled in, and every field is used', () => {
  for (const s of SCRIPTS.flatMap((g) => g.scripts)) {
    const used = [...new Set([...s.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
    expect(used, s.title).toEqual((s.fields ?? []).map((f) => f.key));
  }
});

test('a message is copied whole, with the usual number already in it', async () => {
  render(<ScriptsPage />);
  await copy('All bought');
  expect(copyText).toHaveBeenLastCalledWith(SCRIPTS[3].scripts[0].text);
  await copy('Buying everything out');
  expect(copyText.mock.lastCall![0]).toContain('it takes up to 20 minutes.');
});

test('a message with an empty field is not copied until it is filled in', async () => {
  render(<ScriptsPage />);
  await copy('Too much for the level');
  expect(copyText).not.toHaveBeenCalled();
  expect(show).toHaveBeenCalledWith('Fill in the fields first');
  expect(screen.getByLabelText('They want, g')).toHaveFocus();
  await userEvent.type(screen.getByLabelText('They want, g'), '300');
  await userEvent.type(screen.getByLabelText('Level'), '30');
  await userEvent.type(screen.getByLabelText('Max, g'), '100');
  await copy('Too much for the level');
  expect(copyText).toHaveBeenCalledWith('Sorry, 300g is too much for level 30. The most I can do at this level is 100g. Would that work for you?');
});
