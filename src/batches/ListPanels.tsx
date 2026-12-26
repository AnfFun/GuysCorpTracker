import { useEffect, useRef } from 'react';
import { parseNum, plural } from '../lib/format';
import { useToast } from '../shell/Toast';
import { copyText } from '../transfer/clipboard';
import { Icon } from '../ui/Icon';
import { CommitInput } from './CommitInput';
import {
  bought, nextCopy, orderOf, paid, postpone, received, repostRows, reshuffle, startBuying, totals, withOrder, withPercents, withRepost, type Buying, type State,
} from './model';
import { goldSum, parsePrice, postPrice, sellPrice } from './money';

interface Props {
  state: State;
  update: (s: State) => void;
}

function useCopy() {
  const toast = useToast();
  return (text: string, what: string) => {
    copyText(text).then(() => toast.show(`${what} copied`), () => toast.show(`Couldn't copy the ${what.toLowerCase()}`));
  };
}

export function BatchesPanel({ state, update, onListed }: Props & { onListed: () => void }) {
  const toast = useToast();
  const copy = useCopy();
  const o = orderOf(state), t = totals(o);
  /** Listed items have no number: the buyer's messages count only the batches. */
  const number = (i: number) => o.batches.slice(0, i + 1).filter((b) => !b.listed).length;
  const remove = (i: number) => {
    update(withOrder(state, { batches: o.batches.filter((_, k) => k !== i), buy: null }));
    toast.show(o.batches[i].listed ? `${o.batches[i].name} removed` : `Batch #${number(i)} removed`, () => update(state));
  };
  return (
    <div className="pn">
      <div className="ph"><h2>Batches</h2><button className="btn sm" type="button" onClick={onListed}><Icon name="plus" size={16} />Listed items</button></div>
      {o.batches.length === 0 ? <p className="empty">No batches yet.</p> : (
        <div className="scroll">
          <table className="btab">
            <thead><tr><th>Item</th><th className="n">They pay</th><th className="n">Each at</th><th className="n">They get</th><th><span className="mut">Actions</span></th></tr></thead>
            <tbody>
              {o.batches.map((b, i) => (
                <tr key={i}>
                  <td>{b.name}<small>{b.listed ? 'listed already' : `#${number(i)}, level ${b.level || '?'}`}, {b.lots.length} {plural(b.lots.length, ['lot', 'lots'])}</small></td>
                  <td className="n" data-l="They pay">{b.listed ? '—' : goldSum(paid(b))}</td><td className="n" data-l="Each at">{sellPrice(b.sell)}</td><td className="n" data-l="They get">{goldSum(received(b))}</td>
                  <td>
                    <div className="act">
                      {!b.listed && <button type="button" aria-label={`Copy the message of batch ${number(i)}`} onClick={() => copy(b.message, 'Message')}><Icon name="copy" size={18} /></button>}
                      <button type="button" aria-label={b.listed ? `Remove ${b.name}` : `Remove batch ${number(i)}`} onClick={() => remove(i)}><Icon name="del" size={18} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>Total<small>{t.lots} {plural(t.lots, ['lot', 'lots'])}</small></td><td className="n" data-l="They pay">{goldSum(t.pay)}</td><td /><td className="n" data-l="They get">{goldSum(t.get)}</td><td /></tr></tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

export function BuyPanel({ state, update }: Props) {
  const toast = useToast();
  const copy = useCopy();
  const o = orderOf(state), t = totals(o), b = o.buy;
  const list = useRef<HTMLOListElement>(null);
  // The current copy stays in sight, with the one bought before it.
  useEffect(() => {
    const at = list.current?.querySelector<HTMLElement>('.cur');
    if (at) list.current!.scrollTop = at.offsetTop - at.offsetHeight;
  }, [b]);
  if (!b) {
    return (
      <div className="pn bform">
        <div className="ph"><h2>Buying</h2></div>
        <p className="hint">
          {!o.batches.length ? 'Add batches first.'
            : t.sent >= t.goal ? `Order covered: ${t.lots} ${plural(t.lots, ['lot', 'lots'])} to buy back once they are posted.`
              : `Not covered yet, ${goldSum(t.goal - t.sent)} missing. You can still start.`}
        </p>
        <div className="acts"><button className="btn pri" type="button" disabled={!o.batches.length} onClick={() => update(withOrder(state, { buy: startBuying(o) }))}>Start buying in random order</button></div>
      </div>
    );
  }
  const set = (buy: Buying) => update(withOrder(state, withPercents({ ...o, buy }, state.settings)));
  const cur = nextCopy(b), done = b.queue.filter((x) => x.done);
  const stop = () => {
    update(withOrder(state, { buy: null }));
    if (done.length) toast.show('Buying progress and repost list cleared', () => update(state));
  };
  return (
    <div className="pn bform">
      <div className="ph"><h2>Buying</h2><span className="mut">Bought {done.length} of {b.queue.length}, paid {goldSum(done.reduce((n, x) => n + x.sell, 0))} of {goldSum(t.get)}</span></div>
      <div className="bnext" aria-live="polite">
        {cur ? <><span className="ddl">Buy next</span><b>{cur.name}</b><strong>{sellPrice(cur.sell)}</strong></> : <b>All bought</b>}
      </div>
      {cur && (
        <div className="acts">
          <button className="btn pri" type="button" onClick={() => set(bought(b))}>Bought</button>
          <button className="btn" type="button" onClick={() => set(postpone(b))}>Not there yet, later</button>
          <button className="btn" type="button" onClick={() => copy(cur.name, 'Name')}>Copy name</button>
        </div>
      )}
      <ol ref={list} className="bqueue" tabIndex={0} aria-label="Buying order">
        {b.queue.map((x) => <li key={`${x.b}-${x.k}`} className={x.done ? 'done' : x === cur ? 'cur' : undefined}><span>{x.name}</span><span>{sellPrice(x.sell)}</span></li>)}
      </ol>
      <div className="acts">
        {cur && <button className="btn sm" type="button" onClick={() => set(reshuffle(b))}>Reshuffle the rest</button>}
        <button className="btn sm" type="button" onClick={stop}>Back to batches</button>
      </div>
    </div>
  );
}

export function RepostPanel({ state, update }: Props) {
  const toast = useToast();
  const copy = useCopy();
  const o = orderOf(state), rows = repostRows(o);
  const limit = (key: 'repostMin' | 'repostMax') => ({
    inputMode: 'decimal' as const,
    value: String(state.settings[key]),
    onCommit: (text: string) => {
      const v = parseNum(text);
      if (!(v >= 0)) return;
      const settings = { ...state.settings, [key]: v };
      update(withOrder({ ...state, settings }, withPercents(o, settings)));
    },
  });
  const change = (key: string, c: Parameters<typeof withRepost>[2]) => update(withOrder(state, { buy: withRepost(o.buy!, key, c) }));
  const total = (of: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + of(r), 0);
  const all = total((r) => r.price * r.bought);
  return (
    <div className="pn bform">
      <div className="ph"><h2>Repost</h2>{rows.length > 0 && <span className="mut">Posted {total((r) => r.posted)} of {total((r) => r.bought)}</span>}</div>
      <div className="g2">
        <label>Above the buyer's price from, %<CommitInput {...limit('repostMin')} /></label>
        <label>to, %<CommitInput {...limit('repostMax')} /></label>
      </div>
      {rows.length === 0 ? <p className="empty">Items show up here as you buy them back.</p> : (
        <>
          <div className="scroll">
            <table className="btab">
              <thead><tr><th>Item</th><th className="n">You paid</th><th className="n">Post at</th><th><span className="mut">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const left = r.bought - r.posted, pct = (r.price / r.cost - 1) * 100;
                  return (
                    <tr key={r.key} className={left > 0 ? undefined : 'pend'}>
                      <td>{r.name}<small>{r.level && `level ${r.level}, `}{r.bought} of {r.copies} bought</small></td>
                      <td className="n" data-l="You paid">{goldSum(r.cost)}{r.lowest !== r.highest && <small>{goldSum(r.lowest)} – {goldSum(r.highest)}</small>}</td>
                      <td className="n" data-l="Post at">
                        <CommitInput
                          className="bpost" aria-label={`Price for ${r.name}`} title="Type your own price; leave it empty for the suggested one" value={postPrice(r.price)}
                          onCommit={(text) => {
                            const c = parsePrice(text);
                            if (text.trim() && !(c > 0)) toast.show('Type the price like 33g 49s');
                            else change(r.key, { price: c > 0 ? c : null });
                          }}
                        />
                        <small>{pct >= 0 ? '+' : ''}{pct.toFixed(1)}%</small>
                      </td>
                      <td>
                        <div className="act">
                          <button type="button" aria-label={`Copy ${r.name}`} onClick={() => copy(r.name, 'Name')}><Icon name="copy" size={18} /></button>
                          {left > 0
                            ? <button type="button" className="btn sm" onClick={() => change(r.key, { posted: r.bought })}>Posted {left}</button>
                            : <button type="button" className="btn sm" onClick={() => change(r.key, { posted: 0 })}>Undo</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="hint">You paid {goldSum(total((r) => r.cost * r.bought))}. If all sell: {goldSum(all)}, {goldSum(all * 0.95)} after the 5% AH cut.</p>
        </>
      )}
    </div>
  );
}
