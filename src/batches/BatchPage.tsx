import { useEffect, useState } from 'react';
import { plural } from '../lib/format';
import { useToast } from '../shell/Toast';
import { Dropdown } from '../ui/Dropdown';
import { DraftPanel } from './DraftPanel';
import { ListedDialog } from './ListedDialog';
import { BatchesPanel, BuyPanel, RepostPanel } from './ListPanels';
import { emptyDraft, fitSell, isStateKey, loadState, META, newOrder, saveState, written, type Order, type State } from './model';
import { textReader, type ReadListed } from './ocr';
import { NewOrderDialog, OrderPanel } from './OrderPanel';

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const orderLabel = (o: Order): string =>
  [`${when.format(o.created)}: ${o.amount}g`, ...META.map((k) => o[k]).filter(Boolean), `${written(o).length} ${plural(written(o).length, ['batch', 'batches'])}`].join(', ');

/** Covers an order for gold with batches of AH lots: the buyer buys them out and reposts them, then we buy them back. */
export function BatchPage() {
  const toast = useToast();
  const [state, setState] = useState(loadState);
  const [draft, setDraft] = useState(() => emptyDraft(state));
  const [creating, setCreating] = useState(false);
  const [listed, setListed] = useState<{ items: ReadListed[]; shot: string | null } | null>(null);
  const closeListed = () => {
    if (listed?.shot) URL.revokeObjectURL(listed.shot);
    setListed(null);
  };

  /** Every change is kept at once, and the next batch's price follows the order and the limits. */
  const update = (s: State, next = draft) => {
    setState(s);
    setDraft(fitSell(s, next));
    try {
      saveState(s);
    } catch {
      toast.show("Couldn't save: this browser's storage is full or turned off");
    }
  };

  useEffect(() => {
    void textReader().catch(() => {}); // starts the download now; a failure shows up when a screenshot is read
    const onStorage = (e: StorageEvent) => { if (isStateKey(e.key)) setState(loadState()); }; // changed in another tab
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return (
    <section>
      <div className="vh">
        <div>
          <h1>AH batch helper</h1>
          <p className="sub">A screenshot of an item's lots becomes a batch and a message for the buyer. Then buy the copies back and repost them. Orders are kept in this browser only.</p>
        </div>
        <div className="border">
          <Dropdown
            label="Order" value={state.currentId} options={[...state.orders].reverse().map((o) => ({ value: o.id, label: orderLabel(o) }))}
            onChange={(currentId) => update({ ...state, currentId }, { ...draft, message: null })}
          />
          <button className="btn" type="button" onClick={() => setCreating(true)}>New order</button>
        </div>
      </div>
      <div className="batch">
        <div className="bcol">
          <OrderPanel state={state} update={update} />
          <DraftPanel state={state} draft={draft} setDraft={setDraft} onAdded={update} onListed={(items, shot) => setListed({ items, shot: URL.createObjectURL(shot) })} />
        </div>
        <div className="bcol">
          <BatchesPanel state={state} update={update} onListed={() => setListed({ items: [], shot: null })} />
          <BuyPanel state={state} update={update} />
          <RepostPanel state={state} update={update} />
        </div>
      </div>
      <ListedDialog
        state={state} read={listed?.items ?? null} shot={listed?.shot ?? null} onClose={closeListed}
        onAdd={(s, copies) => {
          closeListed();
          update(s);
          toast.show(`${copies} ${plural(copies, ['item', 'items'])} added`, () => update(state));
        }}
      />
      <NewOrderDialog
        state={state} open={creating} onClose={() => setCreating(false)}
        onCreate={(amount, meta, lists) => {
          const o = newOrder(amount, meta), s = { ...state, lists, orders: [...state.orders, o], currentId: o.id };
          setCreating(false);
          update(s, emptyDraft(s));
        }}
      />
    </section>
  );
}
