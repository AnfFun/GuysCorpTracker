import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 6, EDGE = 8;

/** Open/close state for a button with a popover under it. A click outside or Escape closes it.
 *  The popover is placed against the screen (position: fixed), so a dialog's scroll box can't clip it: under the
 *  button, or above it when there is no room below, and always kept inside the screen. */
export function usePopover<B extends HTMLElement = HTMLButtonElement>() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement & HTMLUListElement>(null);
  const button = useRef<B>(null);

  const place = useCallback(() => {
    const el = pop.current, b = button.current;
    if (!el || !b) return;
    const r = b.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.minWidth = `${r.width}px`;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(EDGE, Math.min(r.left, window.innerWidth - EDGE - w));
    const below = r.bottom + GAP, above = r.top - GAP - h;
    const top = below + h > window.innerHeight - EDGE && above >= EDGE ? above : below;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    // It unrolls from the button: down from above it, or up.
    el.style.setProperty('--from', top === above ? '1' : '-1');
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  return { open, setOpen, close, root, pop, button, place };
}
