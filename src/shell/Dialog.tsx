import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { LEAVE, calm } from '../ui/motion';

interface Props {
  open: boolean;
  onClose: () => void;
  /** For a form with long typing: Esc and the backdrop do nothing, only the X closes it. */
  onlyX?: boolean;
  /** The id of its heading, which names it. */
  labelledBy?: string;
  children: ReactNode;
}

/** The native <dialog>, opened as a modal while `open` is true. Esc and the backdrop close it, unless `onlyX`. Closed, it
 *  fades with what it showed last. */
export function Dialog({ open, onClose, onlyX = false, labelledBy, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  /** The press began on the backdrop. Selecting text and letting go outside also ends in a click there. */
  const pressed = useRef(false);
  /** What it shows, and still shows while it fades: by then its owner may have cleared what it was about. */
  const [state, setState] = useState<{ open: boolean; kept: ReactNode }>({ open, kept: null });
  const shown = useRef<ReactNode>(null);
  if (state.open !== open) setState({ open, kept: open || calm() ? null : shown.current });
  useEffect(() => { if (open) shown.current = children; });
  useEffect(() => {
    if (!state.kept) return;
    const t = setTimeout(() => setState((s) => ({ ...s, kept: null })), LEAVE);
    return () => clearTimeout(t);
  }, [state.kept]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      // `close` comes a moment later: by then the dialog may be open again, and that one must stay.
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onCancel={(e) => { e.preventDefault(); if (!onlyX) onClose(); }}
      // The browser lets a second Esc through whatever `cancel` says, so with `onlyX` the key itself is stopped.
      onKeyDown={(e) => { if (onlyX && e.key === 'Escape') e.preventDefault(); }}
      onPointerDown={(e) => { pressed.current = e.target === ref.current; }}
      onClick={(e) => { if (!onlyX && pressed.current && e.target === ref.current) onClose(); }}
    >
      {open && onlyX && <button className="dlgx" type="button" aria-label="Close" onClick={onClose}><Icon name="del" size={20} /></button>}
      {open ? children : state.kept}
    </dialog>
  );
}
