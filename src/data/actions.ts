import type { AllData } from './api';

/** What saving something needs besides the row itself: loading the data again and telling the person, with Undo or without. */
export interface ActionCtx {
  reload: () => Promise<AllData | null>;
  show: (msg: string, undo?: () => Promise<void> | void) => void;
}

/** The same toast, and `then` once its Undo has done its work. */
export const undoing = (show: ActionCtx['show'], then?: () => void): ActionCtx['show'] => (msg, undo) =>
  show(msg, undo && (async () => {
    await undo();
    then?.();
  }));
