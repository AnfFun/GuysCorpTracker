import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { M, V, baseData } from '../test/fixtures';
import type { Transfer } from './api';
import { TransferPage } from './TransferPage';

const show = vi.fn();
const api = vi.hoisted(() => ({
  loadTransfers: vi.fn(), transfersMark: vi.fn(), sendText: vi.fn(), sendImage: vi.fn(),
  loadImage: vi.fn(), deleteTransfer: vi.fn(), restoreTransfer: vi.fn(),
}));
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), ...api }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

const at = '2026-12-23T10:00:00Z';
const note: Transfer = { id: 't1', body: 'line one\nline two', image_path: null, created_by: V, created_at: at };
const shot: Transfer = { id: 't2', body: null, image_path: 'a.png', created_by: M, created_at: at };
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
  api.loadImage.mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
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

test('files that are too big or not pictures are refused with a reason', async () => {
  render(<TransferPage />);
  await screen.findByText('Nothing sent yet.');
  paste(document.body, [png('big.png', 10 * 1024 * 1024 + 1)]);
  expect(await screen.findByText('A screenshot can be up to 10 MB.')).toBeInTheDocument();
  paste(document.body, [new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })]);
  expect(await screen.findByText('Only PNG, JPEG, WebP and GIF pictures can be sent.')).toBeInTheDocument();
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
