import { afterEach, vi } from 'vitest';

const had = window.matchMedia;

/** jsdom can't animate, so everything on the pages stands still in tests. This turns motion on for one test and gives
 *  every animation that was started. */
export function moving({ reduced = false } = {}) {
  const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel: () => {} }));
  Element.prototype.animate = animate as never;
  window.matchMedia = ((q: string) => ({ matches: reduced && q.includes('reduced-motion'), media: q })) as never;
  return animate;
}

afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = had;
});
