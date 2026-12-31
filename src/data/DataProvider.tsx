import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadAll, type AllData } from './api';

interface DataState {
  data: AllData | null;
  error: string | null;
  /** Loads everything again: what it loaded, or null when it failed and the old data stays. */
  reload: () => Promise<AllData | null>;
}

const Ctx = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AllData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    try {
      const d = await loadAll();
      if (my === seq.current) {
        setData(d);
        setError(null);
      }
      return d;
    } catch (e) {
      if (my === seq.current) setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, []);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  if (!data && error) {
    return (
      <div className="boot" role="alert">
        <p>Couldn't load data.</p>
        <p className="hint">{error}</p>
        <button className="btn pri" type="button" onClick={() => void reload()}>Retry</button>
      </div>
    );
  }
  if (!data) return <div className="boot" aria-busy="true">Loading…</div>;
  return <Ctx.Provider value={{ data, error, reload }}>{children}</Ctx.Provider>;
}

/** Inside DataProvider `data` is always loaded. */
export function useData(): DataState & { data: AllData } {
  const v = useContext(Ctx);
  if (!v || !v.data) throw new Error('useData must be used inside DataProvider');
  return v as DataState & { data: AllData };
}
