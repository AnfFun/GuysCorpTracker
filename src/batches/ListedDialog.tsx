import { useState } from 'react';
import { int, parseNum, plural } from '../lib/format';
import { Dialog } from '../shell/Dialog';
import { Icon } from '../ui/Icon';
import { CommitInput } from './CommitInput';
import { learn } from './digits';
import { addListed, groupListed, listedRow, orderOf, totals, type ListedRow, type State } from './model';
import { goldSum, parsePrice, sellPrice } from './money';
import type { ReadListed } from './ocr';

interface Props {
  state: State;
  /** What the screenshot shows; an empty list starts the form by hand; null keeps it closed. */
  read: ReadListed[] | null;
  shot: string | null;
  onClose: () => void;
  onAdd: (s: State, copies: number) => void;
}

/** Items the buyer has on the AH already: nothing to write to them, only to count and to buy. */
export function ListedDialog({ read, onClose, ...rest }: Props) {
  return <Dialog open={read !== null} onClose={onClose} onlyX>{read && <ListedForm {...rest} read={read} />}</Dialog>;
}

function ListedForm({ state, read, shot, onAdd }: Omit<Props, 'onClose'> & { read: ReadListed[] }) {
  const o = orderOf(state);
  const [rows, setRows] = useState<ListedRow[]>(() => (read.length ? groupListed(read, o) : [listedRow()]));
  const [err, setErr] = useState('');
  const change = (row: ListedRow, c: Partial<ListedRow>) => setRows((all) => all.map((r) => (r === row ? { ...r, ...c } : r)));
  const picked = rows.filter((r) => r.on);
  const sum = picked.reduce((n, r) => n + (r.price > 0 ? r.price * r.count : 0), 0), copies = picked.reduce((n, r) => n + r.count, 0);

  function add() {
    if (!picked.length) return setErr('Tick the items to add.');
    if (picked.some((r) => !r.name.trim())) return setErr('Enter the item name.');
    if (picked.some((r) => !(r.price > 0))) return setErr('A price is not readable: type it like 21g 31s.');
    for (const r of picked) learn(r.groups, r.groups.map(() => r.price));
    onAdd(addListed(state, picked), copies);
  }

  return (
    <form className="dlg listed" onSubmit={(e) => { e.preventDefault(); add(); }} noValidate>
      <h2>Items already on the AH</h2>
      <p className="hint">They count towards the order at their price and join the buying list. The buyer gets no message about them.</p>
      {shot && read.length > 0 && <img src={shot} alt="The buyer's items on the AH" />}
      <ul>
        {rows.map((r, i) => (
          <li key={r.id} className={r.on ? undefined : 'off'}>
            <input type="checkbox" aria-label={`Add ${r.name || `item ${i + 1}`}`} checked={r.on} onChange={(e) => change(r, { on: e.target.checked })} />
            <label className="nm">Item<input autoComplete="off" value={r.name} onChange={(e) => change(r, { name: e.target.value })} /></label>
            <label>Copies<CommitInput inputMode="numeric" value={String(r.count)} onCommit={(text) => { const v = Math.round(parseNum(text)); if (v > 0) change(r, { count: v }); }} /></label>
            <label className={r.doubt ? 'doubt' : undefined}>
              Price each
              <CommitInput
                value={r.price > 0 ? sellPrice(r.price) : r.raw} placeholder="21g 31s" aria-invalid={r.raw !== '' && !(r.price > 0)}
                onCommit={(raw) => change(r, { raw, price: parsePrice(raw), doubt: false })}
              />
            </label>
            {(r.known > 0 || r.doubt) && (
              <small className={r.doubt ? 'warn' : undefined}>
                {r.doubt && 'Check this price. '}
                {r.known > 0 && (r.on ? `${r.known} more ${r.known === 1 ? 'is' : 'are'} in the batches already.` : 'In the batches already.')}
              </small>
            )}
          </li>
        ))}
      </ul>
      <button className="btn sm" type="button" onClick={() => setRows([...rows, listedRow()])}><Icon name="plus" size={16} />Item</button>
      <p className="hint">
        {int(copies)} {plural(copies, ['item', 'items'])} for {goldSum(sum)}. With them you send {goldSum(totals(o).sent + sum)} of {o.amount}g.
      </p>
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit">Add {int(copies)} {plural(copies, ['item', 'items'])}</button>
      </div>
    </form>
  );
}
