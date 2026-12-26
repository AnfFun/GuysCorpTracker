import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { pickOption } from '../test/ui';
import { BatchPage } from './BatchPage';

const show = vi.fn();
const copyText = vi.hoisted(() => vi.fn());
const ocr = vi.hoisted(() => ({ readShot: vi.fn(), textReader: vi.fn() }));
const digits = vi.hoisted(() => ({ examples: vi.fn(), learn: vi.fn() }));
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));
vi.mock('../transfer/clipboard', () => ({ copyText }));
vi.mock('./ocr', () => ocr);
vi.mock('./digits', () => digits);

const groups = [[[1]], [[1]], [[1]]];
beforeEach(() => {
  localStorage.clear();
  show.mockReset();
  copyText.mockReset().mockResolvedValue(undefined);
  digits.examples.mockReset().mockResolvedValue([]);
  digits.learn.mockReset();
  ocr.textReader.mockReset().mockResolvedValue({});
  ocr.readShot.mockReset().mockResolvedValue({
    kind: 'lots', name: "Bonecaster's Belt of the Channeler", level: 50, lots: [{ copper: 11999, doubtful: false, groups }, { copper: 19900, doubtful: true, groups }],
  });
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
const shot = () => fireEvent.paste(document.body, { clipboardData: { files: [new File(['x'], 's.png', { type: 'image/png' })] } });
const message = () => (screen.getByLabelText('Message') as HTMLTextAreaElement).value;

test('a pasted screenshot fills the batch in, and adding it copies the message', async () => {
  render(<BatchPage />);
  shot();
  expect(await screen.findByText(/Read 2 lots, check the 1 in amber/)).toBeInTheDocument();
  expect(screen.getByLabelText('Item')).toHaveValue("Bonecaster's Belt of the Channeler");
  expect(screen.getByLabelText('Called')).toHaveValue('belts');
  const doubtful = screen.getByLabelText('Lot 2, check this price');
  expect(doubtful).toHaveValue('1g 99s 0c');
  await userEvent.clear(doubtful);
  await userEvent.type(doubtful, '1 99 99');
  const sent = message();
  expect(sent).toMatch(/^.*\n.*\n.*\n\n1 - buy/);
  await userEvent.click(screen.getByRole('button', { name: 'Add batch and copy message' }));
  expect(digits.learn).toHaveBeenCalledWith([groups, groups], [11999, 19999]);
  expect(copyText.mock.calls[0][0]).toContain("belts");
  expect(screen.getByRole('heading', { name: 'Next batch, #2' })).toBeInTheDocument();
  expect(screen.getByLabelText('Item')).toHaveValue('');
  expect(JSON.parse(localStorage.getItem('ahbh.state.v1')!).orders[0].batches[0].lots).toEqual([11999, 19999]);
});

test('an unreadable lot price is not added', async () => {
  render(<BatchPage />);
  await userEvent.type(screen.getByLabelText('Item'), 'Belt');
  await userEvent.click(screen.getByRole('button', { name: 'Lot' }));
  await userEvent.type(screen.getByLabelText('Lot 1'), 'abc');
  await userEvent.click(screen.getByRole('button', { name: 'Add batch and copy message' }));
  expect(screen.getByRole('alert')).toHaveTextContent('A lot price is not readable');
  expect(screen.getByText('No batches yet.')).toBeInTheDocument();
});

test('batches are bought back one by one, then posted; a removed batch can be put back', async () => {
  render(<BatchPage />);
  shot();
  await screen.findByText(/Read 2 lots/);
  await userEvent.click(screen.getByRole('button', { name: 'Add batch and copy message' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start buying in random order' }));
  await userEvent.click(screen.getByRole('button', { name: 'Bought' }));
  expect(screen.getByText(/Bought 1 of 2/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Bought' }));
  expect(screen.getByText('All bought')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Posted 2' }));
  expect(screen.getByText('Posted 2 of 2')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Remove batch 1' }));
  expect(screen.getByText('No batches yet.')).toBeInTheDocument();
  const undo = show.mock.calls.find(([m]) => m === 'Batch #1 removed')![1];
  await waitFor(() => { undo(); expect(screen.getByText('Posted 2 of 2')).toBeInTheDocument(); });
});

test('a new order takes its own ruleset, region and faction', async () => {
  render(<BatchPage />);
  await userEvent.click(screen.getByRole('button', { name: 'New order' }));
  const dlg = within(screen.getByRole('dialog'));
  await userEvent.clear(dlg.getByLabelText('Gold to deliver, g'));
  await userEvent.type(dlg.getByLabelText('Gold to deliver, g'), '900');
  await userEvent.click(dlg.getByRole('button', { name: /^Region / }));
  await userEvent.click(screen.getByRole('option', { name: 'Add…' }));
  await userEvent.type(dlg.getByLabelText('New region'), 'Asia{Enter}');
  await userEvent.click(dlg.getByRole('button', { name: 'Create order' }));
  const saved = JSON.parse(localStorage.getItem('ahbh.state.v1')!);
  expect(saved.orders[1]).toMatchObject({ amount: 900, region: 'Asia' });
  expect(saved.lists.region).toEqual(['EU', 'US', 'Asia']);
  await pickOption('Region', 'EU');
  expect(JSON.parse(localStorage.getItem('ahbh.state.v1')!).orders[1].region).toBe('EU');
});

const cuffs = { name: 'Magiskull Cuffs', level: null, copper: 347500, doubtful: false, groups };

test('a screenshot of the items on sale opens its own form, and they join the order without a message', async () => {
  ocr.readShot.mockResolvedValue({ kind: 'listed', items: [cuffs, cuffs, { ...cuffs, name: 'Boots', copper: 301600, doubtful: true }] });
  render(<BatchPage />);
  shot();
  const dlg = within(await screen.findByRole('dialog'));
  expect(dlg.getByText(/3 items for 99\.66g/)).toBeInTheDocument();
  await userEvent.click(dlg.getByRole('checkbox', { name: 'Add Boots' }));
  await userEvent.click(dlg.getByRole('button', { name: 'Add 2 items' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(copyText).not.toHaveBeenCalled();
  expect(digits.learn).toHaveBeenCalledWith([groups, groups], [347500, 347500]);
  expect(screen.getByText('listed already, 2 lots')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Next batch, #1' })).toBeInTheDocument();
  expect(show).toHaveBeenCalledWith('2 items added', expect.any(Function));
  expect(screen.getByRole('button', { name: 'Remove Magiskull Cuffs' })).toBeInTheDocument();
  shot(); // the same screenshot again: what is in the order already is not offered twice
  expect(within(await screen.findByRole('dialog')).getByRole('checkbox', { name: 'Add Magiskull Cuffs' })).not.toBeChecked();
});

test('listed items can be typed in by hand', async () => {
  render(<BatchPage />);
  await userEvent.click(screen.getByRole('button', { name: 'Listed items' }));
  const dlg = within(screen.getByRole('dialog'));
  await userEvent.type(dlg.getByLabelText('Item'), 'Cuffs');
  await userEvent.click(dlg.getByRole('button', { name: 'Add 1 item' }));
  expect(dlg.getByRole('alert')).toHaveTextContent('A price is not readable');
  await userEvent.type(dlg.getByLabelText('Price each'), '34.75');
  await userEvent.click(dlg.getByRole('button', { name: 'Add 1 item' }));
  expect(screen.getByText('listed already, 1 lot')).toBeInTheDocument();
});
