import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { fieldsOf, pieces, type Script } from './scripts';
import { ScriptsPage } from './ScriptsPage';

const show = vi.fn();
const copyText = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ loadScripts: vi.fn(), addScript: vi.fn(), changeScript: vi.fn(), deleteScript: vi.fn() }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));
vi.mock('../transfer/clipboard', () => ({ copyText }));
vi.mock('./api', () => api);

const level: Script = { id: 's1', stage: 'questions', title: 'Too much', body: 'Sorry, {They want}g is too much for level {Level}. Max {Max=100}g.', position: 1 };
const done: Script = { id: 's2', stage: 'finish', title: 'All bought', body: 'Done!', position: 4 };

beforeEach(() => {
  show.mockReset();
  copyText.mockReset().mockResolvedValue(undefined);
  Object.values(api).forEach((f) => f.mockReset().mockResolvedValue(undefined));
  api.loadScripts.mockResolvedValue([level, done]);
});
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('fields come from the text itself, each once, with their starting values', () => {
  expect(fieldsOf('{A} {B=2} {A=1} {B} { } {}')).toEqual({ A: '1', B: '2' });
  expect(pieces('a {A} { } {}', { A: 'x' }).map((p) => p.text).join('')).toBe('a x { } {}');
});

test('a message is copied only when its fields are filled in', async () => {
  render(<ScriptsPage />);
  await screen.findByText('Too much');
  await click('Copy: Too much');
  expect(copyText).not.toHaveBeenCalled();
  expect(screen.getByLabelText('They want')).toHaveFocus();
  await userEvent.type(screen.getByLabelText('They want'), '300');
  await userEvent.type(screen.getByLabelText('Level'), '30');
  await click('Copy: Too much');
  expect(copyText).toHaveBeenCalledWith('Sorry, 300g is too much for level 30. Max 100g.');
});

test('an edited script is saved in its place, and Undo brings the old text back', async () => {
  render(<ScriptsPage />);
  await screen.findByText('All bought');
  await click('Edit: All bought');
  const text = within(screen.getByRole('dialog')).getByLabelText('Message');
  expect(text).toHaveValue('Done!');
  await userEvent.clear(text);
  await click('Save');
  expect(screen.getByRole('alert')).toHaveTextContent('Enter the message.');
  await userEvent.type(text, 'All done');
  await click('Save');
  expect(api.changeScript).toHaveBeenCalledWith({ ...done, body: 'All done' });
  await waitFor(() => expect(show).toHaveBeenCalledWith('Script saved', expect.any(Function)));
  await act(() => show.mock.lastCall![1]());
  expect(api.changeScript).toHaveBeenLastCalledWith(done);
});

test('a script moved to another stage, or a new one, goes to its end', async () => {
  render(<ScriptsPage />);
  await screen.findByText('Too much');
  await click('Edit: Too much');
  await userEvent.click(screen.getByRole('button', { name: /^Stage / }));
  await userEvent.click(screen.getByRole('option', { name: 'Finish' }));
  await click('Save');
  expect(api.changeScript).toHaveBeenCalledWith({ ...level, stage: 'finish', position: 5 });
  await click('New script');
  const dlg = within(screen.getByRole('dialog'));
  await userEvent.type(dlg.getByLabelText('Title'), ' Hello ');
  await userEvent.type(dlg.getByLabelText('Message'), 'Hi');
  await click('Save');
  expect(api.addScript).toHaveBeenCalledWith({ stage: 'start', title: 'Hello', body: 'Hi', position: 1 });
});

test('when saving fails the text stays in the form', async () => {
  api.changeScript.mockRejectedValue(new Error('offline'));
  render(<ScriptsPage />);
  await screen.findByText('All bought');
  await click('Edit: All bought');
  await click('Save');
  expect(await screen.findByText("Couldn't save: offline")).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByLabelText('Message')).toHaveValue('Done!');
});

test('a deleted script can be put back', async () => {
  render(<ScriptsPage />);
  await screen.findByText('All bought');
  await click('Delete: All bought');
  expect(api.deleteScript).toHaveBeenCalledWith('s2');
  await waitFor(() => expect(show).toHaveBeenCalledWith('Script deleted', expect.any(Function)));
  await act(() => show.mock.lastCall![1]());
  expect(api.addScript).toHaveBeenCalledWith(done);
});
