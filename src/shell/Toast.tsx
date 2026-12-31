import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { LEAVE, calm } from '../ui/motion';

interface ToastApi {
  show: (msg: string, undo?: () => Promise<void> | void) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; undo?: () => Promise<void> | void; leaving?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    if (calm()) return setT(null);
    setT((old) => old && { ...old, leaving: true });
    timer.current = setTimeout(() => setT(null), LEAVE);
  }, []);

  const show = useCallback<ToastApi['show']>((msg, undo) => {
    clearTimeout(timer.current);
    setT({ msg, undo });
    timer.current = setTimeout(hide, 6500);
  }, [hide]);

  return (
    <Ctx.Provider value={{ show }}>
      {children}
      {t && (
        <div className={t.leaving ? 'toast leaving' : 'toast'} role="status">
          <span>{t.msg}</span>
          {t.undo && (
            <button type="button" onClick={() => {
              const u = t.undo!;
              hide();
              Promise.resolve()
                .then(u)
                .catch((e) => show(`Couldn't undo: ${e instanceof Error ? e.message : String(e)}`));
            }}>Undo</button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = (): ToastApi => useContext(Ctx);
