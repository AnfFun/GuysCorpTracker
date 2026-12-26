import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { M, V, baseData } from '../test/fixtures';
import type { Transfer } from './api';
import { TransferPage } from './TransferPage';

const show = vi.fn();
const api = vi.hoisted(() => ({
  loadTransfers: vi.fn(), transfersMark: vi.fn(), sendText: vi.fn(), sendImage: vi.fn(), sendFile: vi.fn(), downloadFile: vi.fn(),
  loadStored: vi.fn(), deleteTransfer: vi.fn(), restoreTransfer: vi.fn(),
}));
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), ...api }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

const at = '2026-12-23T10:00:00Z';
const none = { body: null, image_path: null, file_path: null, file_name: null, file_size: null };
const note: Transfer = { ...none, id: 't1', body: 'line one\nline two', created_by: V, created_at: at };
const shot: Transfer = { ...none, id: 't2', image_path: 'a.png', created_by: M, created_at: at };
const zip: Transfer = { ...none, id: 't3', file_path: 'f1', file_name: 'звіт 1.zip', file_size: 2 * 1024 * 1024, created_by: M, created_at: at };
const png = (name = 's.png', size = 3) => new File([new Uint8Array(size)], name, { type: 'image/png' });
const paste = (target: Element, files: File[], text = '') =>
  fireEvent.paste(target, { clipboardData: { files, getData: (t: string) => (t === 'text/plain' ? text : '') } });

const writeText = vi.fn();
const write = vi.fn();

beforeEach(() => {
  show.mockReset();
  Object.values(api).forEach((f) => f.mockReset().mockResolvedValue(undefined));
  api.loadTransfers.mockResolvedValue([]);
  api.transfersMark.mockResolvedValue('0:');
  api.loadStored.mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
  api.deleteTransfer.mockImplementation(async (item: Transfer, file: Blob | null) => ({ item, file }));
  URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('ClipboardItem', class { constructor(readonly items: Record<string, Promise<Blob>>) {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
/** user-event puts its own clipboard in place on setup, so ours goes in after it. */
const useClipboard = () => {
  writeText.mockReset().mockResolvedValue(undefined);
  write.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText, write } });
};

test('an empty form sends nothing, a text is sent exactly as typed and leaves the form', async () => {
  render(<TransferPage />);
  expect(await screen.findByText('Nothing sent yet.')).toBeInTheDocument();
  const send = screen.getByRole('button', { name: 'Send' });
  expect(send).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Text'), ' a b');
  await userEvent.click(send);
  expect(api.sendText).toHaveBeenCalledWith(' a b');
  expect(screen.getByLabelText('Text')).toHaveValue('');
  expect(api.loadTransfers).toHaveBeenCalledTimes(2);
});

test('a screenshot pasted anywhere on the page waits in the form until it is sent', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  const file = png();
  paste(document.body, [file]);
  expect(await screen.findByAltText('Screenshot 1')).toBeInTheDocument();
  expect(api.sendImage).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Send 1 screenshot' }));
  expect(api.sendImage).toHaveBeenCalledWith(file);
  await waitFor(() => expect(screen.queryByAltText('Screenshot 1')).not.toBeInTheDocument());
});

test('text copied from an office app stays text, though its clipboard also holds a picture', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  paste(document.body, [png()], 'cells');
  expect(screen.getByLabelText('Text')).toHaveValue('cells');
  expect(screen.queryByAltText('Screenshot 1')).not.toBeInTheDocument();
});

test('any other file, and a picture too big to show, waits by name and is sent as a file', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  const svg = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' });
  const big = png('big.png', 10 * 1024 * 1024 + 1);
  paste(document.body, [svg, png(), big]);
  expect(await screen.findByText('a.svg')).toBeInTheDocument();
  expect(screen.getByText('10 MB')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Text'), 'hi');
  await userEvent.click(screen.getByRole('button', { name: 'Send text, 1 screenshot and 2 files' }));
  expect(api.sendFile.mock.calls).toEqual([[svg], [big]]);
  expect(api.sendImage).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText('a.svg')).not.toBeInTheDocument());
});

test('a file can be chosen from the disk and taken off again', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  await userEvent.upload(screen.getByLabelText('Files'), new File(['x'], 'WTF.zip'));
  await userEvent.click(await screen.findByRole('button', { name: 'Remove WTF.zip' }));
  expect(screen.queryByText('WTF.zip')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('a file copied in Finder is a file, though its name comes along as text', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  paste(document.body, [new File(['x'], 'WTF.zip')], 'WTF.zip');
  expect(await screen.findByRole('button', { name: 'Send 1 file' })).toBeInTheDocument();
  expect(screen.getByLabelText('Text')).toHaveValue('');
});

test('a file shows its name and size, downloads under its own name and can be put back after deletion', async () => {
  api.loadTransfers.mockResolvedValue([zip]);
  render(<TransferPage />);
  expect(await screen.findByText('звіт 1.zip')).toBeInTheDocument();
  expect(screen.getByText('2 MB')).toBeInTheDocument();
  expect(api.loadStored).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Download звіт 1.zip' }));
  expect(api.downloadFile).toHaveBeenCalledWith('f1', 'звіт 1.zip');
  await userEvent.click(screen.getByRole('button', { name: 'Delete file' }));
  await waitFor(() => expect(show).toHaveBeenCalledWith('File deleted', expect.any(Function)));
  await act(() => show.mock.calls[0][1]());
  expect(api.restoreTransfer).toHaveBeenCalledWith({ item: zip, file: expect.any(Blob) });
});

test('files that are too big or empty are refused with a reason', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  const huge = new File(['x'], 'huge.zip');
  Object.defineProperty(huge, 'size', { value: 50 * 1024 * 1024 + 1 });
  paste(document.body, [huge]);
  expect(await screen.findByText('A file can be up to 50 MB.')).toBeInTheDocument();
  paste(document.body, [new File([], 'folder')]);
  expect(await screen.findByText(/An empty file or a folder can't be sent/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('after an error the form keeps only what was not sent', async () => {
  api.sendImage.mockRejectedValue(new Error('offline'));
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  await userEvent.type(screen.getByLabelText('Text'), 'hi');
  paste(document.body, [png()]);
  await userEvent.click(await screen.findByRole('button', { name: 'Send text and 1 screenshot' }));
  expect(await screen.findByText("Couldn't send: offline")).toBeInTheDocument();
  expect(screen.getByLabelText('Text')).toHaveValue('');
  expect(screen.getByAltText('Screenshot 1')).toBeInTheDocument();
});

test('copy puts the whole text, or the picture as PNG, on the clipboard', async () => {
  api.loadTransfers.mockResolvedValue([note, shot]);
  render(<TransferPage />);
  await screen.findByAltText(/Screenshot from Max/);
  useClipboard();
  fireEvent.click(screen.getByRole('button', { name: 'Copy text' }));
  await waitFor(() => expect(show).toHaveBeenCalledWith('Text copied'));
  expect(writeText).toHaveBeenCalledWith('line one\nline two');
  fireEvent.click(screen.getByRole('button', { name: 'Copy screenshot' }));
  await waitFor(() => expect(show).toHaveBeenCalledWith('Screenshot copied'));
  expect((await write.mock.calls[0][0][0].items['image/png']).type).toBe('image/png');
});

test('a deleted screenshot can be put back with its file', async () => {
  api.loadTransfers.mockResolvedValue([shot]);
  render(<TransferPage />);
  await screen.findByAltText(/Screenshot from Max/);
  await userEvent.click(screen.getByRole('button', { name: 'Delete screenshot' }));
  expect(api.deleteTransfer).toHaveBeenCalledWith(shot, expect.any(Blob));
  await waitFor(() => expect(show).toHaveBeenCalledWith('Screenshot deleted', expect.any(Function)));
  await act(() => show.mock.calls[0][1]());
  expect(api.restoreTransfer).toHaveBeenCalledWith({ item: shot, file: expect.any(Blob) });
});

test('what another partner sends appears by itself, and the list is read again only when it changed', async () => {
  vi.useFakeTimers();
  render(<TransferPage />);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(api.loadTransfers).toHaveBeenCalledTimes(1);
  api.transfersMark.mockResolvedValue('1:t1');
  api.loadTransfers.mockResolvedValue([note]);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(screen.getByText(/line one/)).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(api.loadTransfers).toHaveBeenCalledTimes(2);
});
