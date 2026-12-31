import { Suspense, lazy, useEffect, useRef, useState, type ComponentProps, type ComponentType } from 'react';
import type { Chat as ChatType } from './Chat';
import { useAuth } from '../auth/AuthProvider';
import { plural } from '../lib/format';
import { Icon } from '../ui/Icon';
import { probe } from './probe';
import { useWeek } from './seen';
import { useNotes } from './useNotes';

// The chat brings the Claude SDK with it: it is loaded when someone opens it, not with the site.
// Its file can be gone: a deploy renames it, and a tab opened before asks for the old one.
const Chat = lazy<ComponentType<ComponentProps<typeof ChatType>>>(() => import('./Chat').then((m) => ({ default: m.Chat }), () => ({ default: NoChat })));

/** In the chat's place when it can't be loaded, so that the page under it stays. */
function NoChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className="achat" id="assistant" role="dialog" aria-label="Assistant" hidden={!open}>
      <header><h2>Assistant</h2><button className="ib" type="button" aria-label="Close" onClick={onClose}><Icon name="del" size={20} /></button></header>
      <div className="alog"><p className="aproblem">The chat didn't load. Reload the page.<button className="lnk" type="button" onClick={() => location.reload()}>Reload</button></p></div>
    </div>
  );
}

/** The pulsing circle in the corner of every page, and the chat it opens. Without the assistant's server there is none. */
export function Assistant() {
  const { me } = useAuth();
  const [version, setVersion] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** Once opened the chat stays, only hidden, so an answer on its way still comes. */
  const [used, setUsed] = useState(false);
  /** An answer is on its way: the pirate rocks. */
  const [busy, setBusy] = useState(false);
  const circle = useRef<HTMLButtonElement>(null);
  const [week, onWeek] = useWeek(me?.id);
  const { unread, reload, markRead } = useNotes(version ? me?.id : undefined);
  const news = unread.length + (week ? 1 : 0);
  const name = !news ? 'Assistant' : unread.length ? `Assistant: ${news} new ${plural(news, ['message', 'messages'])}` : "Assistant: last week's summary";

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
        className={['acircle', open && 'open', busy && 'thinking'].filter(Boolean).join(' ')} ref={circle} type="button" aria-label={name} tabIndex={open ? -1 : 0} aria-expanded={open} aria-controls="assistant"
        onClick={() => { if (open) close(); else { setUsed(true); setOpen(true); } }}
      >
        <img src="/assistant.webp" alt="" width={60} height={60} />
        {news > 0 && <i className="abadge">{news}</i>}
      </button>
      {used && <Suspense fallback={null}><Chat key={me.id} version={version} open={open} onClose={close} onLeave={() => setOpen(false)} onBusy={setBusy} week={!!week} onWeek={onWeek} unread={unread} onRead={markRead} loadNotes={reload} /></Suspense>}
    </>
  );
}
