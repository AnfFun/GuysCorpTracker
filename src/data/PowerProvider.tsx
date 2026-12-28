import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadPower, type Power } from './power';

interface PowerState {
  /** The last known schedule; null until the first answer. */
  power: Power | null;
  /** The last check didn't get through. */
  failed: boolean;
}

const EVERY = 5 * 60000;
const Ctx = createContext<PowerState>({ power: null, failed: false });

/** The power cuts at the computer. Volynoblenergo changes them during the day, so they are asked for again every
 *  few minutes while the site is in view, and when someone comes back to it. */
export function PowerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PowerState>({ power: null, failed: false });

  useEffect(() => {
    let on = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      loadPower().then(
        (power) => { if (on) setState({ power, failed: false }); },
        () => { if (on) setState((s) => ({ ...s, failed: true })); },
      );
    };
    load();
    const t = setInterval(load, EVERY);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const usePower = (): PowerState => useContext(Ctx);
