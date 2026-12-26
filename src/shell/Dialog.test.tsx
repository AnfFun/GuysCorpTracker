import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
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
