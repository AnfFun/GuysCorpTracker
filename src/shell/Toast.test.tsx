import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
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
