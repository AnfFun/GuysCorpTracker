import type { ActionCtx } from '../data/actions';
import { sendNotes, takeBackNotes } from '../data/api';

/** A message to one partner or both, by profile id. */
export interface NoteDraft {
  to: string[];
  text: string;
}
export const LONGEST_NOTE = 2000;

/** `names`: to whom, for the toast. Undo takes back what nobody has read yet. */
export async function storeNote(d: NoteDraft, names: string, { show }: ActionCtx): Promise<void> {
  const sent = await sendNotes(d.to, d.text);
  show(`Message sent to ${names}`, async () => {
    if ((await takeBackNotes(sent.map((n) => n.id))) < sent.length) throw new Error('It has been read already.');
  });
}
