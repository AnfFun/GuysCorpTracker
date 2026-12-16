import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ToastApi {
  show: (msg: string, undo?: () => Promise<void> | void) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; undo?: () => Promise<void> | void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback<ToastApi['show']>((msg, undo) => {
    clearTimeout(timer.current);
    setT({ msg, undo });
    timer.current = setTimeout(() => setT(null), 6500);
  }, []);

  return (
    <Ctx.Provider value={{ show }}>
      {children}
      {t && (
        <div className="toast" role="status">
          <span>{t.msg}</span>
          {t.undo && (
            <button type="button" onClick={() => {
              const u = t.undo!;
              setT(null);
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
