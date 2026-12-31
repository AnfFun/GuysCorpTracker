import { useEffect, useState } from 'react';
import { addDays, kyivToday, weekStart } from '../lib/dates';
import type { Range } from '../lib/period';

// Apart from week.ts: the circle needs this on every page, and the rest only comes with the chat.

/** The last whole week, Monday to Sunday. */
export const lastWeek = (today: string): Range & { from: string; to: string } => ({ from: addDays(weekStart(today), -7), to: addDays(weekStart(today), -1) });

const KEY = 'assistant-week:';
/** The week a partner hasn't been told of yet in this browser, if there is one. */
export const unseen = (uid: string, today: string): Range | null => {
  const week = lastWeek(today);
  return localStorage.getItem(KEY + uid) === week.from ? null : week;
};
export const markSeen = (uid: string, today: string): void => {
  try {
    localStorage.setItem(KEY + uid, lastWeek(today).from);
  } catch { /* storage is full or off: it is told again when the page is next loaded */ }
};

/** The week waiting to be told, and what to call once it is. A tab left open over Sunday night notices the Monday. */
export function useWeek(uid: string | undefined): [Range | null, () => void] {
  const [today, setToday] = useState(kyivToday);
  const [told, setTold] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => setToday(kyivToday()), 60_000);
    return () => clearInterval(t);
  }, []);
  const week = uid ? unseen(uid, today) : null;
  return [week && told !== `${uid} ${week.from}` ? week : null, () => {
    if (!uid) return;
    markSeen(uid, today);
    setTold(`${uid} ${lastWeek(today).from}`);
  }];
}
