import { useEffect, useRef, useState, type PointerEvent as Press } from 'react';
import { DAY, STEP, shift, type Times } from '../lib/schedule';
import type { Booking } from '../lib/types';

/** How long a finger rests on a booking before it is picked up, in ms, and how far it may tremble meanwhile, in px. */
const HOLD = 250;
const SLOP = 6;
/** Near the top or the bottom of the screen (its bars included) the page scrolls along, in px. */
const EDGE = 110;

export interface Drag {
  b: Booking;
  /** Where it would land now, and the day the pointer is on. */
  to: Times;
  date: string;
}

/** Carries a booking along the week: `list` holds a `.pctrack` line of 24 hours per day of `days`.
 *  A mouse takes it as soon as it moves, a finger after a short hold, so that scrolling moves nothing. */
export function useDrag(days: string[], onDrop: (b: Booking, to: Times) => void) {
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  // Stays true after the drop until the next press: the click that ends a drag must not open the form.
  const dragged = useRef(false);
  const dropped = useRef(onDrop);
  useEffect(() => { dropped.current = onDrop; });

  useEffect(() => {
    const el = list.current!;
    // React listens to touchmove passively, and Safari ignores a listener added after the touch began.
    const still = (e: TouchEvent) => { if (cancel.current && dragged.current) e.preventDefault(); };
    el.addEventListener('touchmove', still, { passive: false });
    return () => { el.removeEventListener('touchmove', still); cancel.current?.(); };
  }, []);

  /** The day line nearest to a point and the minute on it. */
  const at = (x: number, y: number) => {
    const rows = [...list.current!.querySelectorAll('.pctrack')].map((t) => t.getBoundingClientRect());
    const off = rows.map((r) => Math.abs(y - (r.top + r.bottom) / 2));
    const day = off.indexOf(Math.min(...off)), r = rows[day];
    return { day, min: Math.min(DAY, Math.max(0, ((x - r.left) / r.width) * DAY)) };
  };

  /** Every press on a line comes here, with your booking under it, if any. */
  const press = (e: Press, b?: Booking) => {
    if (cancel.current) return;
    dragged.current = false;
    if (!b || e.button || e.ctrlKey) return;
    const id = e.pointerId, mouse = e.pointerType === 'mouse', x0 = e.clientX, y0 = e.clientY;
    const from = at(x0, y0), ac = new AbortController(), { signal } = ac;
    let x = x0, y = y0, to: Times = b, frame = 0;

    const follow = () => {
      const p = at(x, y);
      to = shift(b, Math.round(((p.day - from.day) * DAY + p.min - from.min) / STEP) * STEP);
      setDrag({ b, to, date: days[p.day] });
    };
    const scroll = () => {
      const by = y < EDGE ? -8 : y > window.innerHeight - EDGE ? 8 : 0;
      if (by) { window.scrollBy(0, by); follow(); }
      frame = requestAnimationFrame(scroll);
    };
    const take = () => { dragged.current = true; follow(); frame = requestAnimationFrame(scroll); };
    const hold = mouse ? undefined : setTimeout(take, HOLD);
    const end = () => {
      ac.abort();
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      cancel.current = null;
      setDrag(null);
    };
    cancel.current = end;

    window.addEventListener('pointermove', (m) => {
      if (m.pointerId !== id) return;
      x = m.clientX; y = m.clientY;
      if (dragged.current) follow();
      else if (Math.hypot(x - x0, y - y0) > SLOP) (mouse ? take : end)();
    }, { signal });
    window.addEventListener('pointerup', (u) => {
      if (u.pointerId !== id) return;
      end();
      if (dragged.current && Date.parse(to.starts_at) !== Date.parse(b.starts_at)) dropped.current(b, to);
    }, { signal });
    window.addEventListener('pointercancel', (c) => { if (c.pointerId === id) end(); }, { signal });
    window.addEventListener('keydown', (k) => { if (k.key === 'Escape') end(); }, { signal });
    // A long press on Android asks for a menu, which would take the booking out of the hand.
    if (!mouse) window.addEventListener('contextmenu', (c) => c.preventDefault(), { signal });
  };

  return { list, drag, press, dragged };
}
