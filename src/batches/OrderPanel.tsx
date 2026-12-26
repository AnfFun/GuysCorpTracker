import { useState, type FormEvent } from 'react';
import { parseNum } from '../lib/format';
import { Dialog } from '../shell/Dialog';
import { Dropdown } from '../ui/Dropdown';
import { CommitInput } from './CommitInput';
import { aroundRange, META, orderOf, spendShare, totals, withOrder, type Meta, type Settings, type State } from './model';
import { goldSum } from './money';

const LABEL: Record<Meta, string> = { ruleset: 'Ruleset', region: 'Region', faction: 'Faction' };
const ADD = '__add';

interface MetaProps {
  lists: State['lists'];
  value: Record<Meta, string>;
  onPick: (key: Meta, value: string, isNew: boolean) => void;
}

/** Ruleset, region and faction; "Add…" in a list takes a new entry and keeps it there. */
function MetaFields({ lists, value, onPick }: MetaProps) {
  const [adding, setAdding] = useState<Meta | null>(null);
  return META.map((key) => adding === key ? (
    <label key={key}>
      New {LABEL[key].toLowerCase()}
      <input
        autoFocus autoComplete="off" onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = ''; setAdding(null); }
        }}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setAdding(null);
          if (v) onPick(key, v, !lists[key].includes(v));
        }}
      />
    </label>
  ) : (
    <Dropdown
      key={key} label={LABEL[key]} value={value[key]}
      options={[
        { value: '', label: '—' },
        ...[...new Set([...lists[key], ...(value[key] ? [value[key]] : [])])].map((v) => ({ value: v, label: v })),
        { value: ADD, label: 'Add…' },
      ]}
      onChange={(v) => (v === ADD ? setAdding(key) : onPick(key, v, false))}
    />
  ));
}

export function OrderPanel({ state, update }: { state: State; update: (s: State) => void }) {
  const o = orderOf(state), t = totals(o), around = aroundRange(state, o);
  const left = t.goal - t.sent;

  const setting = (key: keyof Settings) => ({
    inputMode: 'decimal' as const,
    value: String(state.settings[key]),
    onCommit: (text: string) => {
      const v = parseNum(text);
      if (v >= 0) update({ ...state, settings: { ...state.settings, [key]: v } });
    },
  });

  return (
    <div className="pn bform">
      <div className="ph"><h2>Order</h2></div>
      <div className="g2 pair">
        <label>
          Gold to deliver, g
          <CommitInput inputMode="numeric" value={String(o.amount)} onCommit={(text) => { const v = Math.round(parseNum(text)); if (v > 0) update(withOrder(state, { amount: v })); }} />
        </label>
        <MetaFields
          lists={state.lists} value={o}
          onPick={(key, v, isNew) => {
            const s = withOrder(state, { [key]: v });
            update(isNew ? { ...s, lists: { ...s.lists, [key]: [...s.lists[key], v] } } : s);
          }}
        />
      </div>
      <div
        className={left > 0 ? 'bprog' : 'bprog done'} role="progressbar" aria-label="Order covered"
        aria-valuenow={Math.round(Math.max(0, Math.min(100, (t.sent / t.goal) * 100)))}
      >
        <i style={{ width: `${Math.max(0, Math.min(100, (t.sent / t.goal) * 100))}%` }} />
      </div>
      <dl className="trio bstats">
        <div><dt>They sell for</dt><dd>{goldSum(t.get)}</dd></div>
        <div><dt>They spend</dt><dd>{goldSum(t.pay)}</dd></div>
        <div><dt>You send</dt><dd>{goldSum(t.sent)}</dd></div>
        <div>{left > 0 ? <><dt>Still needed</dt><dd>{goldSum(left)}</dd></> : <><dt>Order</dt><dd>Covered</dd></>}</div>
      </dl>
      <p className="hint">
        “Around {around.lo}-{around.hi}g in total”{' '}
        {around.fixed ? 'was sent in the first message.' : `goes into the first message: ${o.amount}g plus what the buyer spends, about ${Math.round(spendShare(state) * 100)}% of their sales.`}
        {t.lots > 0 && ` After the 5% AH cut they keep ${goldSum(t.get * 0.95 - t.pay)}.`}
      </p>
      <div className="g2">
        <label>Sell price from, g<CommitInput {...setting('minSell')} /></label>
        <label>Sell price to, g<CommitInput {...setting('maxSell')} /></label>
        <label>Overpay cap, g<CommitInput {...setting('overpayCap')} title="The batch that covers the order overpays it by at most this much" /></label>
      </div>
    </div>
  );
}

export function NewOrderDialog({ state, open, onClose, onCreate }: {
  state: State; open: boolean; onClose: () => void; onCreate: (amount: number, meta: Record<Meta, string>, lists: State['lists']) => void;
}) {
  return <Dialog open={open} onClose={onClose}><NewOrderForm state={state} onClose={onClose} onCreate={onCreate} /></Dialog>;
}

/** Starts from the last order's choices. */
function NewOrderForm({ state, onClose, onCreate }: Omit<Parameters<typeof NewOrderDialog>[0], 'open'>) {
  const last = orderOf(state);
  const [amount, setAmount] = useState(String(last.amount));
  const [meta, setMeta] = useState<Record<Meta, string>>({ ruleset: last.ruleset, region: last.region, faction: last.faction });
  const [lists, setLists] = useState(state.lists);
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = Math.round(parseNum(amount));
    if (!(v > 0)) return setErr('Enter the gold to deliver.');
    onCreate(v, meta, lists);
  };
  return (
    <form className="dlg" onSubmit={submit} noValidate>
      <h2>New order</h2>
      <label>Gold to deliver, g<input inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <MetaFields
        lists={lists} value={meta}
        onPick={(key, v, isNew) => {
          setMeta({ ...meta, [key]: v });
          if (isNew) setLists({ ...lists, [key]: [...lists[key], v] });
        }}
      />
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit">Create order</button>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
