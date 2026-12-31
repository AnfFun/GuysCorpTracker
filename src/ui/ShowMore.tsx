import { useState } from 'react';

const PAGE = 10;

/** The first rows of a long list, 10 more per click. A new `resetKey` (such as a filter) starts again from 10. The row
 *  numbered `upTo` is shown in any case. */
export function useShowMore<T>(rows: T[], resetKey: unknown = null, upTo = 0) {
  const [st, setSt] = useState({ key: resetKey, n: PAGE });
  const n = Math.max(Object.is(st.key, resetKey) ? st.n : PAGE, Math.ceil(upTo / PAGE) * PAGE);
  return {
    visible: rows.slice(0, n),
    left: Math.max(0, rows.length - n),
    showMore: () => setSt({ key: resetKey, n: n + PAGE }),
  };
}

export function ShowMore({ left, showMore }: { left: number; showMore: () => void }) {
  if (left <= 0) return null;
  return (
    <div className="more">
      <button className="btn sm" type="button" onClick={showMore}>
        Show {Math.min(left, PAGE)} more <span className="mut">({left} left)</span>
      </button>
    </div>
  );
}
