import { useEffect, useRef, useState } from 'react';
import { calm } from '../ui/motion';

/** At most so many words of one piece wait for each other, or a long piece would lag behind. */
const QUEUE = 14, STEP = 24;
/** How long a word takes to come into focus, in ms; `say` in motion.css. */
const FOCUS = 420;

/** An answer. While it is `live` each word comes into focus, those of one piece one after another. Once all are there it is
 *  plain text: a hidden chat would say them all again when it is opened. */
export function Words({ text, live = false }: { text: string; live?: boolean }) {
  /** When each word begins. A word keeps its time while more come after it. */
  const waits = useRef<number[]>([]);
  const [plain, setPlain] = useState(!live);
  useEffect(() => {
    if (live || plain) return;
    const t = setTimeout(() => setPlain(true), QUEUE * STEP + FOCUS);
    return () => clearTimeout(t);
  }, [live, plain]);
  if (plain || calm()) return <>{text}</>;
  const w = waits.current, before = w.length;
  return text.split(/(\s+)/).map((x, i) => {
    w[i] ??= Math.min(QUEUE, Math.max(0, i - before) / 2) * STEP;
    return i % 2 || !x ? x : <span key={i} style={{ animationDelay: `${w[i]}ms` }}>{x}</span>;
  });
}
