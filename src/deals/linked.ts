import { useEffect, useRef } from 'react';

/** A record the page was opened for, as in /deals?at=<id>. The key is new with each such link, the same one pressed again
 *  too. */
export interface Linked {
  id: string;
  key: string;
}

export const linkTo = (id: string): string => `/deals?at=${encodeURIComponent(id)}`;

/** Marks the row of a linked record and brings it into view, once for each link. Gives what to put on a row. */
export function useLinkedRow(link: Linked | null | undefined, visible: string[]) {
  const row = useRef<HTMLTableRowElement>(null), seen = useRef('');
  const key = link && visible.includes(link.id) ? link.key : '';
  useEffect(() => {
    if (!key || seen.current === key) return;
    seen.current = key;
    row.current?.scrollIntoView?.({ block: 'center' });
    row.current?.focus({ preventScroll: true });
  }, [key]);
  return (id: string) => (link?.id === id ? { ref: row, className: 'here', tabIndex: -1 } : {});
}

/** How far down a list the linked record is: that many rows have to be shown. */
export const reach = (link: Linked | null | undefined, ids: string[]): number => (link ? ids.indexOf(link.id) + 1 : 0);
