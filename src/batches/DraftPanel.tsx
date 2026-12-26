import { useEffect, useRef, useState } from 'react';
import { parseNum, plural } from '../lib/format';
import { useToast } from '../shell/Toast';
import { copyText } from '../transfer/clipboard';
import { Icon } from '../ui/Icon';
import { CommitInput } from './CommitInput';
import { examples, learn } from './digits';
import {
  addBatch, allLotsRead, closingRange, draftLot, draftLots, emptyDraft, fitSell, messageFor, named, orderOf, paid, received, totals, written, type Draft, type State,
} from './model';
import { goldSum, lotPrice, parsePrice } from './money';
import { readShot, type Groups, type ReadListed } from './ocr';
import { newWording, thingFor } from './words';

interface Props {
  state: State;
  draft: Draft;
  setDraft: (d: Draft | ((old: Draft) => Draft)) => void;
  onAdded: (s: State, next: Draft) => void;
  /** The screenshot shows items the buyer has on sale, not one item's lots. */
  onListed: (items: ReadListed[], shot: File) => void;
}

/** The next batch: a screenshot fills it in, the player corrects it, and the message for the buyer writes itself. */
export function DraftPanel({ state, draft, setDraft, onAdded, onListed }: Props) {
  const toast = useToast();
  const [shot, setShot] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  /** The digits as read, for learning; dropped when lots were added or removed, as they no longer line up. */
  const read = useRef<Groups[] | null>(null);
  const run = useRef(0);
  const now = useRef(state);
  now.current = state;

  const o = orderOf(state), lots = draftLots(draft), batch = { lots, sell: draft.sell };
  const message = messageFor(state, draft);
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  const setLots = (list: Draft['lots']) => setDraft((d) => fitSell(state, { ...d, lots: list }));

  const open = async (file: File | undefined) => {
    if (!file) return;
    const my = ++run.current, url = URL.createObjectURL(file);
    setShot(url);
    setErr('');
    setStatus('Reading the screenshot…');
    read.current = null;
    try {
      const r = await readShot(url, await examples());
      if (my !== run.current) return;
      if (r.kind === 'listed') {
        reset();
        onListed(r.items, file);
        return;
      }
      read.current = r.lots.map((l) => l.groups);
      setDraft((d) => fitSell(now.current, {
        ...d, name: r.name, level: r.level === null ? '' : String(r.level), thing: thingFor(r.name), thingTyped: false,
        lots: r.lots.map((l) => draftLot(l.copper, l.doubtful)), message: null,
      }));
      const doubts = r.lots.filter((l) => l.doubtful).length;
      setStatus(`Read ${r.lots.length} ${plural(r.lots.length, ['lot', 'lots'])}${doubts ? `, check the ${doubts} in amber` : ''}. Fix anything that is off before adding.`);
    } catch (x) {
      if (my !== run.current) return;
      setStatus('');
      setErr(`Couldn't read the screenshot: ${x instanceof Error ? x.message : String(x)}. Fill the fields by hand.`);
    }
  };
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      void openRef.current(file);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot); }, [shot]);

  const reset = () => {
    run.current++;
    read.current = null;
    setShot(null);
    setStatus('');
    setErr('');
  };

  async function copy(failed = "Couldn't copy: select the text and press Ctrl+C") {
    try {
      await copyText(message);
      toast.show('Message copied');
    } catch {
      toast.show(failed);
    }
  }
  function add() {
    if (!draft.name.trim()) return setErr('Enter the item name.');
    if (!draft.lots.length) return setErr('Add the lots.');
    if (!allLotsRead(draft)) return setErr('A lot price is not readable: type it like 2g 70s 63c.');
    if (read.current) learn(read.current, lots);
    void copy("Batch added, but the message wasn't copied: use the copy button in Batches");
    const next = addBatch(state, draft);
    reset();
    onAdded(next, emptyDraft(next, draft.sell));
  }

  const before = totals(o), after = totals(o, batch), extra = after.sent - after.goal;
  const covers = lots.length > 0 && before.sent < before.goal && extra >= 0;
  const tooMuch = covers && extra > state.settings.overpayCap * 10000 + 1;

  return (
    <div className="pn bform">
      <div className="ph"><h2>Next batch, #{written(o).length + 1}</h2></div>
      <label
        className={over ? 'bdrop over' : 'bdrop'}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void open([...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))); }}
      >
        {shot ? <img src={shot} alt="The item's lots" /> : <span>Paste a screenshot with Ctrl+V, drop it here or click to choose: an item's lots, or the items the buyer already has on the AH</span>}
        <input type="file" accept="image/*" aria-label="Screenshot of the lots" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <p className="hint" role="status">{status}</p>

      <div className="bitem">
        <label>Item<input autoComplete="off" value={draft.name} onChange={(e) => setDraft(named(draft, e.target.value))} /></label>
        <label>Level<input autoComplete="off" inputMode="numeric" value={draft.level} onChange={(e) => set({ level: e.target.value })} /></label>
        <label>Called<input autoComplete="off" value={draft.thing} onChange={(e) => set({ thing: e.target.value, thingTyped: true })} /></label>
      </div>

      <fieldset className="blots">
        <legend>Lots on the AH</legend>
        {draft.lots.map((l, i) => (
          <div key={l.id} className={l.doubt ? 'blot doubt' : 'blot'}>
            <CommitInput
              aria-label={`Lot ${i + 1}${l.doubt ? ', check this price' : ''}`} aria-invalid={!Number.isFinite(l.copper) && l.raw !== ''}
              value={Number.isFinite(l.copper) ? lotPrice(l.copper) : l.raw} placeholder="2g 70s 63c"
              onCommit={(raw) => setLots(draft.lots.map((x) => (x === l ? { ...x, raw, copper: parsePrice(raw), doubt: false } : x)))}
            />
            <button type="button" aria-label={`Remove lot ${i + 1}`} onClick={() => { read.current = null; setLots(draft.lots.filter((x) => x !== l)); }}><Icon name="del" size={16} /></button>
          </div>
        ))}
        <button className="btn sm" type="button" onClick={() => { read.current = null; setLots([...draft.lots, draftLot()]); }}><Icon name="plus" size={16} />Lot</button>
      </fieldset>
      {lots.length > 0 && <p className="hint">{lots.length} {plural(lots.length, ['lot', 'lots'])}, they pay {goldSum(paid(batch))}, {goldSum(paid(batch) / lots.length)} on average.</p>}

      <div className="bsell">
        <label>
          They list each at, g
          <CommitInput
            inputMode="decimal" value={(draft.sell / 10000).toFixed(2)}
            onCommit={(text) => { const v = parseNum(text); if (v > 0) set({ sell: Math.round(v * 100) * 100, sellTyped: true }); }}
          />
        </label>
        <button className="btn" type="button" onClick={() => setDraft({ ...fitSell(state, draft, true), message: null })}>Another price</button>
      </div>
      {lots.length > 0 && (
        <p className={tooMuch ? 'hint warn' : 'hint'}>
          They get {goldSum(received(batch))}.
          {covers && ` This covers the order and overpays it by ${goldSum(extra)}${tooMuch ? `, over the cap${closingRange(state, lots)?.over ? ' even at the lowest price: try fewer lots' : ''}` : ''}.`}
          {draft.sell > state.settings.maxSell * 10000 + 1 && ` The price is above your ${state.settings.maxSell}g limit.`}
        </p>
      )}

      <label>Message<textarea rows={6} value={message} onChange={(e) => set({ message: e.target.value })} /></label>
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="button" onClick={add}>Add batch and copy message</button>
        <button className="btn" type="button" disabled={!message} onClick={() => void copy()}>Copy only</button>
        <button className="btn" type="button" onClick={() => set({ wording: newWording(), message: null })}>Another wording</button>
        <button className="btn" type="button" onClick={() => { reset(); setDraft(emptyDraft(state)); }}>Clear</button>
      </div>
    </div>
  );
}
