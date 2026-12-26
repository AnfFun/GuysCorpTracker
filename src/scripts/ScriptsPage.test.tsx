import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
/** Opens the page with every section shown. */
const openAll = async () => {
  render(<ScriptsPage />);
  await userEvent.click(await screen.findByRole('button', { name: /^All/ }));
};
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('fields come from the text itself, each once, with their starting values', () => {
  expect(fieldsOf('{A} {B=2} {A=1} {B} { } {}')).toEqual({ A: '1', B: '2' });
  expect(pieces('a {A} { } {}', { A: 'x' }).map((p) => p.text).join('')).toBe('a x { } {}');
});

test('a message is copied only when its fields are filled in', async () => {
  await openAll();
  await click('Copy: Too much');
  expect(copyText).not.toHaveBeenCalled();
  expect(screen.getByLabelText('They want')).toHaveFocus();
  await userEvent.type(screen.getByLabelText('They want'), '300');
  await userEvent.type(screen.getByLabelText('Level'), '30');
  await click('Copy: Too much');
  expect(copyText).toHaveBeenCalledWith('Sorry, 300g is too much for level 30. Max 100g.');
});

test('an edited script is saved in its place, and Undo brings the old text back', async () => {
  await openAll();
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
  await openAll();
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
  await openAll();
  await click('Edit: All bought');
  await click('Save');
  expect(await screen.findByText("Couldn't save: offline")).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByLabelText('Message')).toHaveValue('Done!');
});

test('one section is shown at a time, and its cloud says how many scripts it has', async () => {
  render(<ScriptsPage />);
  expect(await screen.findByRole('button', { name: 'Start 0' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('No scripts here yet.')).toBeInTheDocument();
  await click('Finish 1');
  expect(screen.getByText('All bought')).toBeInTheDocument();
  expect(screen.queryByText('Too much')).not.toBeInTheDocument();
});

test('search looks through titles and texts of all sections, and a cloud leaves it', async () => {
  render(<ScriptsPage />);
  const search = await screen.findByRole('searchbox', { name: 'Search scripts' });
  await userEvent.type(search, 'LEVEL sorry');
  expect(screen.getByText('Too much')).toBeInTheDocument();
  expect(screen.queryByText('All bought')).not.toBeInTheDocument();
  await userEvent.type(search, ' zzz');
  expect(screen.getByRole('status')).toHaveTextContent('Nothing found for “LEVEL sorry zzz”.');
  await click('Finish 0');
  expect(search).toHaveValue('');
  expect(screen.getByText('All bought')).toBeInTheDocument();
});

test('a deleted script can be put back', async () => {
  await openAll();
  await click('Delete: All bought');
  expect(api.deleteScript).toHaveBeenCalledWith('s2');
  await waitFor(() => expect(show).toHaveBeenCalledWith('Script deleted', expect.any(Function)));
  await act(() => show.mock.lastCall![1]());
  expect(api.addScript).toHaveBeenCalledWith(done);
});

test('a form being written closes only by its X', async () => {
  await openAll();
  await click('Edit: All bought');
  const dlg = screen.getByRole('dialog');
  await userEvent.type(within(dlg).getByLabelText('Message'), ' and more');
  await userEvent.click(dlg); // the backdrop
  await userEvent.keyboard('{Escape}');
  fireEvent(dlg, new Event('cancel', { cancelable: true }));
  expect(within(dlg).getByLabelText('Message')).toHaveValue('Done! and more');
  expect(within(dlg).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  await userEvent.click(within(dlg).getByRole('button', { name: 'Close' }));
  expect(screen.queryByLabelText('Message')).not.toBeInTheDocument();
});
