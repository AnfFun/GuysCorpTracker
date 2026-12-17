import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Open/close state for a button with a popover under it. A click outside or Escape closes it, and the popover is
 *  nudged left when it would run off the right edge of the screen. */
export function usePopover<B extends HTMLElement = HTMLButtonElement>() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement & HTMLUListElement>(null);
  const button = useRef<B>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    el.style.transform = '';
    const over = el.getBoundingClientRect().right - (window.innerWidth - 8);
    if (over > 0) el.style.transform = `translateX(-${over}px)`;
  }, [open]);

  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  return { open, setOpen, close, root, pop, button };
}
