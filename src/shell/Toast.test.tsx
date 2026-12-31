import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { moving } from '../test/motion';
import { ToastProvider, useToast } from './Toast';

function Deleter({ undo }: { undo: () => Promise<void> }) {
  const toast = useToast();
  return <button type="button" onClick={() => toast.show('Entry deleted', undo)}>delete</button>;
}

test('a failed undo says so instead of closing quietly', async () => {
  render(<ToastProvider><Deleter undo={() => Promise.reject(new Error('Failed to fetch'))} /></ToastProvider>);
  await userEvent.click(screen.getByRole('button', { name: 'delete' }));
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByText("Couldn't undo: Failed to fetch")).toBeInTheDocument();
});

test('a toast fades away, and one that comes meanwhile stays', async () => {
  moving();
  render(<ToastProvider><Deleter undo={() => Promise.resolve()} /></ToastProvider>);
  await userEvent.click(screen.getByRole('button', { name: 'delete' }));
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('status')).toHaveClass('leaving');
  await userEvent.click(screen.getByRole('button', { name: 'delete' }));
  await new Promise((r) => setTimeout(r, 250));
  expect(screen.getByRole('status')).not.toHaveClass('leaving');
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
});
