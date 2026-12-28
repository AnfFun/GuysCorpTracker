import { useEffect, useState } from 'react';

/** The time in ms, refreshed every half a minute, so "free now" and "in 20 min" don't go stale. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}
