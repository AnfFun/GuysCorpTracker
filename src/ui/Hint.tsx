import { useId, useLayoutEffect, useRef, useState } from 'react';

/** A small "i" next to a label. Hover, focus or tap it to read a short note; it closes when the pointer or focus leaves.
 *  (A tap on a phone fires mouseenter and then click, so a click only opens it.) */
export function Hint({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const tip = useRef<HTMLSpanElement>(null);
  // Keep the note on screen: shift it sideways when it would run off either edge.
  useLayoutEffect(() => {
    const el = tip.current;
    if (!open || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    const shift = r.left < 8 ? 8 - r.left : r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : 0;
    if (shift) el.style.transform = `translateX(${shift}px)`;
  }, [open]);
  return (
    <span className="hint-i">
      <button
        type="button" aria-label={`About ${label}`} aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen(true)}
      />
      {open && <span ref={tip} role="tooltip" id={id} className="tip">{text}</span>}
    </span>
  );
}
