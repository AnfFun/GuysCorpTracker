import { useId } from 'react';
import { Dialog } from '../shell/Dialog';
import { Icon } from '../ui/Icon';
import type { Part, Table } from './types';

/** How many rows the chat shows; the rest is behind the eye. */
const FIRST = 5;

function Rows({ part, brief = false }: { part: Part; brief?: boolean }) {
  const shown = part.head.map((h, i) => ({ ...h, i })).filter((h) => !brief || h.brief);
  return (
    <table>
      <thead><tr>{shown.map((h) => <th key={h.i} scope="col" className={h.n ? 'n' : undefined}>{h.label}</th>)}</tr></thead>
      <tbody>
        {(brief ? part.rows.slice(0, FIRST) : part.rows).map((r, k) => <tr key={k}>{shown.map((h) => <td key={h.i} className={h.n ? 'n' : undefined}>{r[h.i]}</td>)}</tr>)}
      </tbody>
      {!brief && part.foot && <tfoot><tr>{shown.map((h) => <td key={h.i} className={h.n ? 'n' : undefined}>{part.foot![h.i]}</td>)}</tr></tfoot>}
    </table>
  );
}

const Figures = ({ table }: { table: Table }) => (table.figures.length > 0 ? (
  <dl>{table.figures.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
) : null);

/** What was looked up, in short: the figures and the first rows. */
export function TableView({ table, onOpen }: { table: Table; onOpen: () => void }) {
  const title = useId(), [first] = table.parts;
  return (
    <section className="atab" aria-labelledby={title}>
      <header>
        <div><h3 id={title}>{table.title}</h3>{table.about && <p>{table.about}</p>}</div>
        <button className="ib" type="button" aria-label={`Look at it in full: ${table.title}`} title="Look at it in full" onClick={onOpen}><Icon name="eye" size={20} /></button>
      </header>
      <Figures table={table} />
      <Rows part={first} brief />
      {first.rows.length > FIRST && <button className="lnk" type="button" onClick={onOpen}>{`Show all ${first.rows.length}`}</button>}
    </section>
  );
}

/** The same in a window of its own: every row and column. */
export function TableDialog({ table, onClose }: { table: Table | null; onClose: () => void }) {
  const title = useId();
  return (
    <Dialog open={!!table} onClose={onClose} labelledBy={title}>
      {table && (
        <>
          <button className="dlgx" type="button" aria-label="Close" onClick={onClose}><Icon name="del" size={20} /></button>
          <div className="dlg atfull">
            <div><h2 id={title}>{table.title}</h2>{table.about && <p className="hint">{table.about}</p>}</div>
            <Figures table={table} />
            {table.parts.map((p, i) => (
              <div key={i}>
                {p.caption && table.parts.length > 1 && <h3>{p.caption}</h3>}
                <div className="scroll"><Rows part={p} /></div>
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
