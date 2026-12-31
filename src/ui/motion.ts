import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Arrivals slow down as a train does; the same curve is --out in motion.css. */
const OUT = 'cubic-bezier(.16,1,.3,1)';
/** How long a dialog or a toast takes to leave, in ms; --leave in motion.css. */
export const LEAVE = 160;

const able = () => typeof Element.prototype.animate === 'function';
/** Nothing should travel, roll or loop: the person asked for less motion, or the browser can't. */
export const calm = (): boolean => !able() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const enter = (el: Element, from: string, o: KeyframeAnimationOptions = {}) => {
  if (!able()) return;
  const still = calm();
  el.animate([{ opacity: 0, ...(!still && { transform: from }) }, { opacity: 1, ...(!still && { transform: 'none' }) }], { duration: 300, easing: OUT, fill: 'backwards', ...o });
};

// For `ref`: they run once, when the element comes. A CSS animation would run again each time the chat is opened.
/** Something new comes up into its place. */
export const rise = (el: Element | null): void => { if (el) enter(el, 'translateY(12px)'); };
/** A message goes from the field, where it was written, to its place. */
export const send = (el: Element | null): void => { if (el) enter(el, 'translate(8px,28px) scale(.94)'); };
/** A table comes up, and its rows after it. */
export const riseRows = (el: Element | null): void => {
  if (!el) return;
  rise(el);
  el.querySelectorAll('tbody tr').forEach((r, i) => enter(r, 'translateY(6px)', { delay: 70 + i * 40 }));
};
/** Things of one list come one after another. */
export const riseEach = (el: Element | null): void => { if (el) [...el.children].forEach((x, i) => enter(x, 'translateY(10px)', { delay: i * 50 })); };
/** Done: the tick is drawn, and the frame of its card lights up. */
export const tick = (el: Element | null): void => {
  if (!el || calm()) return;
  el.querySelector('path')?.animate([{ strokeDasharray: '24 24', strokeDashoffset: 24 }, { strokeDasharray: '24 24', strokeDashoffset: 0 }], { duration: 420, easing: OUT, fill: 'backwards' });
  el.closest('.acard')?.animate([{ borderColor: 'var(--bone)' }, {}], { duration: 1100, easing: 'ease-out' });
};

/** A number that rolls to its new value when it changes. The first one is simply there, and the last is exact. */
export function useRoll(value: number): number {
  const [now, setNow] = useState(value);
  /** What is on the screen. */
  const last = useRef(value);
  useLayoutEffect(() => {
    const from = last.current;
    if (from === value) return;
    const show = (n: number) => { last.current = n; setNow(n); };
    if (calm()) return show(value);
    const began = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const k = Math.min(1, Math.max(0, (t - began) / 600));
      show(k < 1 ? from + (value - from) * (1 - (1 - k) ** 4) : value);
      if (k < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return calm() ? value : now;
}

/** The mark of the open page (a pseudo-element of its link) goes to it from the last one, as a train goes along its line.
 *  Between two lines there is no way. */
export function useTravel(nav: RefObject<HTMLElement | null>, path: string, line: string, mark: '::before' | '::after'): void {
  const was = useRef<{ line: string; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const a = nav.current?.querySelector('[aria-current=page]'), r = a?.getBoundingClientRect(), o = nav.current?.getBoundingClientRect();
    // The rail on a phone and the bar on a computer are not shown and have no size.
    const now = r?.width && o ? { line, x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top } : null;
    const from = was.current;
    was.current = now;
    if (!a || !now || from?.line !== line || calm()) return;
    a.animate([{ transform: `translate(${from.x - now.x}px,${from.y - now.y}px)` }, { transform: 'none' }], { duration: 460, easing: OUT, pseudoElement: mark });
  }, [nav, path, line, mark]);
}
