import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { moving } from '../test/motion';
import { Dialog } from './Dialog';

test('the backdrop closes a dialog, but not text selected in it and let go outside', () => {
  const onClose = vi.fn();
  render(<Dialog open onClose={onClose}><input aria-label="Name" /></Dialog>);
  const dialog = screen.getByRole('dialog');
  fireEvent.pointerDown(screen.getByLabelText('Name'));
  fireEvent.click(dialog);
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.pointerDown(dialog);
  fireEvent.click(dialog);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('a late close signal does not close a dialog that is open again', () => {
  const onClose = vi.fn();
  const { rerender } = render(<Dialog open onClose={onClose}>x</Dialog>);
  const dialog = screen.getByRole('dialog');
  rerender(<Dialog open={false} onClose={onClose}>x</Dialog>);
  rerender(<Dialog open onClose={onClose}>x</Dialog>);
  onClose.mockClear();
  fireEvent(dialog, new Event('close'));
  expect(onClose).not.toHaveBeenCalled();
});

test('a dialog that closes keeps what it showed while it fades, and then lets it go', async () => {
  moving();
  const { rerender } = render(<Dialog open onClose={() => {}}>Edit deal</Dialog>);
  // Its owner has already cleared what it was about.
  rerender(<Dialog open={false} onClose={() => {}}>New deal</Dialog>);
  expect(screen.getByText('Edit deal')).toBeInTheDocument();
  expect(document.querySelector('dialog')).not.toHaveAttribute('open');
  await waitFor(() => expect(screen.queryByText('Edit deal')).not.toBeInTheDocument());
  expect(screen.queryByText('New deal')).not.toBeInTheDocument();
});

test('opened again while it fades it shows the new thing', async () => {
  moving();
  const { rerender } = render(<Dialog open onClose={() => {}}>first</Dialog>);
  rerender(<Dialog open={false} onClose={() => {}}>first</Dialog>);
  rerender(<Dialog open onClose={() => {}}>second</Dialog>);
  expect(screen.getByText('second')).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 250));
  expect(screen.getByText('second')).toBeInTheDocument();
});

test('without motion it is gone at once', () => {
  const { rerender } = render(<Dialog open onClose={() => {}}>first</Dialog>);
  rerender(<Dialog open={false} onClose={() => {}}>first</Dialog>);
  expect(screen.queryByText('first')).not.toBeInTheDocument();
});
