import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { kyivDateOf, kyivToday } from '../lib/dates';
import type { Deal } from '../lib/types';
import { PVE, PVP, baseData } from '../test/fixtures';
import { optionsOf, pickOption } from '../test/ui';
import { DealDialog } from './DealDialog';

const saveDeal = vi.fn();
vi.mock('../data/api', () => ({ saveDeal: (...a: unknown[]) => saveDeal(...a), deleteRow: vi.fn() }));
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data: baseData(), error: null, reload: vi.fn() }) }));
const show = vi.fn();
vi.mock('../shell/Toast', () => ({ useToast: () => ({ show }) }));

beforeEach(() => {
  saveDeal.mockReset().mockResolvedValue({ id: 'new' });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

test('a deal needs gold and a final amount', async () => {
  render(<DealDialog open deal={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('Gold in the deal, g'), '0');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter how much gold the deal was for.');
  await userEvent.clear(screen.getByLabelText('Gold in the deal, g'));
  await userEvent.type(screen.getByLabelText('Gold in the deal, g'), '100');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter the final amount after commission.');
  expect(saveDeal).not.toHaveBeenCalled();
});

test('gold and a comma amount are saved for today', async () => {
  render(<DealDialog open deal={null} onClose={() => {}} />);
  await pickOption('Bot & where', 'EU-PVE-Alliance');
  await userEvent.type(screen.getByLabelText('Gold in the deal, g'), '100');
  await userEvent.type(screen.getByLabelText('Final amount after commission, €'), '11,00');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  const arg = saveDeal.mock.calls[0][0];
  expect(arg).toMatchObject({ bot_id: PVE, gold_qty: 100, amount_eur: 11 });
  expect(arg.id).toBeUndefined();
  expect(kyivDateOf(arg.occurred_at)).toBe(kyivToday());
});

test('an existing deal opens filled in and saves under its id', async () => {
  const deal: Deal = { id: 'd1', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 250, amount_eur: 27.5, status: 'done', source: 'manual', platform: 'g2g', created_by: null };
  render(<DealDialog open deal={deal} onClose={() => {}} />);
  expect(screen.getByLabelText('Gold in the deal, g')).toHaveValue('250');
  await userEvent.clear(screen.getByLabelText('Final amount after commission, €'));
  await userEvent.type(screen.getByLabelText('Final amount after commission, €'), '28');
  await userEvent.click(screen.getByRole('button', { name: 'Save deal' }));
  expect(saveDeal).toHaveBeenCalledWith({ id: 'd1', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 250, amount_eur: 28, platform: 'g2g' });
});

test('a new deal is on G2G until another platform is picked', async () => {
  render(<DealDialog open deal={null} onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('Gold in the deal, g'), '100');
  await userEvent.type(screen.getByLabelText('Final amount after commission, €'), '11');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(saveDeal).toHaveBeenLastCalledWith(expect.objectContaining({ platform: 'g2g' }));
  await pickOption('Platform', 'Eldorado');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(saveDeal).toHaveBeenLastCalledWith(expect.objectContaining({ platform: 'eldorado' }));
});

test('only G2G and Eldorado are offered', async () => {
  render(<DealDialog open deal={null} onClose={() => {}} />);
  expect(await optionsOf('Platform')).toEqual(['G2G', 'Eldorado']);
});

test('a deal on Eldorado opens with its platform and keeps it', async () => {
  const deal: Deal = { id: 'd2', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 250, amount_eur: 27.5, status: 'done', source: 'manual', platform: 'eldorado', created_by: null };
  render(<DealDialog open deal={deal} onClose={() => {}} />);
  expect(screen.getByRole('button', { name: 'Platform Eldorado' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save deal' }));
  expect(saveDeal).toHaveBeenCalledWith(expect.objectContaining({ id: 'd2', platform: 'eldorado' }));
});

test('the deal dialog uses no system select or date field', () => {
  const { container } = render(<DealDialog open deal={null} onClose={() => {}} />);
  expect(container.querySelectorAll('select, input[type=date]')).toHaveLength(0);
});

test('the form opens filled in from a draft, and hands over what it saved', async () => {
  const onSaved = vi.fn();
  render(<DealDialog open deal={null} draft={{ bot_id: PVE, platform: 'eldorado', date: '2026-12-12', gold: 300, amount: 33 }} onClose={() => {}} onSaved={onSaved} />);
  expect(screen.getByRole('button', { name: 'Bot & where EU-PVE-Alliance' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Platform Eldorado' })).toBeInTheDocument();
  expect(screen.getByLabelText('Gold in the deal, g')).toHaveValue('300');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(saveDeal).toHaveBeenCalledWith(expect.objectContaining({ bot_id: PVE, platform: 'eldorado', gold_qty: 300, amount_eur: 33 }));
  expect(onSaved).toHaveBeenCalledWith({ id: 'new' });
});

test('over a deal being edited, the draft wins', async () => {
  const deal: Deal = { id: 'd1', bot_id: PVP, occurred_at: '2026-12-12T10:00:00Z', gold_qty: 250, amount_eur: 27.5, status: 'done', source: 'manual', platform: 'g2g', created_by: null };
  render(<DealDialog open deal={deal} draft={{ bot_id: PVP, platform: 'g2g', date: '2026-12-12', gold: 350, amount: 27.5 }} onClose={() => {}} />);
  expect(screen.getByLabelText('Gold in the deal, g')).toHaveValue('350');
  await userEvent.click(screen.getByRole('button', { name: 'Save deal' }));
  expect(saveDeal).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', gold_qty: 350, occurred_at: '2026-12-12T10:00:00Z' }));
});

test('two quick presses save one deal', async () => {
  let done!: (d: object) => void;
  saveDeal.mockImplementation(() => new Promise((ok) => { done = ok; }));
  render(<DealDialog open deal={null} draft={{ bot_id: PVE, platform: 'eldorado', date: '2026-12-12', gold: 300, amount: 33 }} onClose={() => {}} />);
  const button = screen.getByRole('button', { name: 'Add deal' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(saveDeal).toHaveBeenCalledTimes(1);
  expect(button).toBeDisabled();
  await act(async () => done({ id: 'new' }));
});

test('a refused save can be pressed again', async () => {
  saveDeal.mockRejectedValueOnce(new Error('Failed to fetch'));
  render(<DealDialog open deal={null} draft={{ bot_id: PVE, platform: 'eldorado', date: '2026-12-12', gold: 300, amount: 33 }} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(await screen.findByText('Failed to fetch')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(saveDeal).toHaveBeenCalledTimes(2);
});

test('whoever opened the form hears when what it saved is undone', async () => {
  const onUndone = vi.fn();
  show.mockReset();
  render(<DealDialog open deal={null} draft={{ bot_id: PVE, platform: 'eldorado', date: '2026-12-12', gold: 300, amount: 33 }} onClose={() => {}} onUndone={onUndone} />);
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  expect(onUndone).not.toHaveBeenCalled();
  await show.mock.calls[0][1]();
  expect(onUndone).toHaveBeenCalledTimes(1);
});
