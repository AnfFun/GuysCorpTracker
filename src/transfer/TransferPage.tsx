import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../shell/Toast';
import { ShowMore, useShowMore } from '../ui/ShowMore';
import { deleteTransfer, loadTransfers, markOf, pathOf, restoreTransfer, transfersMark, type Transfer } from './api';
import { Composer } from './Composer';
import { TransferItem } from './TransferItem';

const CHECK_MS = 10_000;

/** Texts, screenshots and files the partners pass to each other. Loaded here, not with the money data, so neither waits for the other. */
export function TransferPage() {
  const toast = useToast();
  const [items, setItems] = useState<Transfer[] | null>(null);
  const [error, setError] = useState('');
  const mark = useRef<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const list = await loadTransfers();
      if (my !== seq.current) return;
      mark.current = markOf(list[0]?.id, list.length);
      setItems(list);
      setError('');
    } catch (x) {
      if (my === seq.current) setError(x instanceof Error ? x.message : String(x));
    }
  }, []);

  useEffect(() => {
    void load();
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const seen = await transfersMark().catch(() => null); // offline: the next check tries again
      if (seen !== null && seen !== mark.current) await load();
    };
    const t = setInterval(() => void check(), CHECK_MS);
    const now = () => void check();
    document.addEventListener('visibilitychange', now);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', now);
    };
  }, [load]);

  async function remove(item: Transfer, file: Blob | null) {
    try {
      const gone = await deleteTransfer(item, file);
      await load();
      // A screenshot or file that never loaded can't be put back, so no Undo is offered for it.
      const undo = pathOf(item) && !file ? undefined : async () => {
        await restoreTransfer(gone);
        await load();
      };
      toast.show(item.file_path ? 'File deleted' : item.image_path ? 'Screenshot deleted' : 'Text deleted', undo);
    } catch (x) {
      toast.show(`Couldn't delete: ${x instanceof Error ? x.message : String(x)}`);
    }
  }

  const page = useShowMore(items ?? []);

  return (
    <section>
      <div className="vh">
        <div>
          <h1>File transfer</h1>
          <p className="sub">Texts, screenshots and files for all three partners. Paste here, copy or download on any other device.</p>
        </div>
      </div>
      <Composer onSent={load} />
      <div className="pn">
        <div className="ph"><h2>Sent</h2></div>
        {error && <p className="err" role="alert">Couldn't load the list: {error} <button className="lnk" type="button" onClick={() => void load()}>Retry</button></p>}
        {items && (items.length
          ? <ul className="tlist">{page.visible.map((i) => <TransferItem key={i.id} item={i} onDelete={remove} />)}</ul>
          : <p className="empty">Nothing sent yet.</p>)}
        {!items && !error && <p className="empty" aria-busy="true">Loading…</p>}
        <ShowMore {...page} />
      </div>
    </section>
  );
}
