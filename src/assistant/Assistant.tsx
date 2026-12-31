import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { probe } from './probe';

// The chat brings the Claude SDK with it: it is loaded when someone opens it, not with the site.
const Chat = lazy(() => import('./Chat').then((m) => ({ default: m.Chat })));

/** The pulsing circle in the corner of every page, and the chat it opens. Without the assistant's server there is none. */
export function Assistant() {
  const { me } = useAuth();
  const [version, setVersion] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** Once opened the chat stays, only hidden, so an answer on its way still comes. */
  const [used, setUsed] = useState(false);
  const circle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let on = true;
    void probe().then((v) => { if (on) setVersion(v); });
    return () => { on = false; };
  }, []);

  if (!me || !version) return null;
  const close = () => {
    setOpen(false);
    circle.current?.focus();
  };
  return (
    <>
      <button
        className={open ? 'acircle open' : 'acircle'} ref={circle} type="button" aria-label="Assistant" aria-expanded={open} aria-controls="assistant"
        onClick={() => { if (open) close(); else { setUsed(true); setOpen(true); } }}
      >
        <img src="/assistant.webp" alt="" width={60} height={60} />
      </button>
      {used && <Suspense fallback={null}><Chat key={me.id} version={version} open={open} onClose={close} /></Suspense>}
    </>
  );
}
