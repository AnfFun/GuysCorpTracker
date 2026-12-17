import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Opens the site's own dropdown labelled `label` and picks the option `option`. */
export async function pickOption(label: string, option: string) {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')} `) }));
  await userEvent.click(screen.getByRole('option', { name: option }));
}

/** The options a dropdown labelled `label` offers (opens it, reads them, closes it again). */
export async function optionsOf(label: string): Promise<string[]> {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')} `) }));
  const names = screen.getAllByRole('option').map((o) => o.textContent ?? '');
  await userEvent.keyboard('{Escape}');
  return names;
}
