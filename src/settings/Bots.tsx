import { useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useData } from '../data/DataProvider';
import type { Bot } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { botProblem, retireBot, storeBot } from './settingsActions';

const text = (x: unknown) => (x instanceof Error ? x.message : String(x));

/** The bots whose gold is sold: every deal belongs to one. Archiving takes a bot off the forms and keeps its deals. */
export function Bots() {
  const { data, reload } = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [vm, setVm] = useState('');
  const [err, setErr] = useState('');
  /** Known at once: the second of two quick presses must not add a second bot. */
  const saving = useRef(false);
  const bots = data.bots.filter((b) => !b.archived_at);

  const close = () => { setAdding(false); setName(''); setVm(''); setErr(''); };

  async function add(e: FormEvent) {
    e.preventDefault();
    const entered = { name, vm }, problem = botProblem(entered, data);
    if (saving.current) return;
    if (problem) return setErr(problem);
    saving.current = true;
    try {
      await storeBot(entered, data, { reload, show: toast.show });
      close();
    } catch (x) {
      setErr(text(x));
    } finally {
      saving.current = false;
    }
  }

  const archive = (b: Bot) => retireBot(b, { reload, show: toast.show }).catch((x: unknown) => toast.show(text(x)));

  return (
    <div className="dlg bots">
      <h2>Bots</h2>
      <ul>
        {bots.map((b) => (
          <li key={b.id}>
            <i style={{ ['--c']: b.color } as CSSProperties} />
            <span><b>{b.name}</b>{b.vm && <small>VM {b.vm}</small>}</span>
            <button className="ib" type="button" aria-label={`Archive ${b.name}`} title="Archive bot" onClick={() => void archive(b)}><Icon name="archive" size={18} /></button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={add} noValidate>
          <label>Server and faction<input autoFocus autoComplete="off" placeholder="Horde-PvP-Europe" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>VM (Hyper-V)<input autoComplete="off" placeholder="Project_12345678" value={vm} onChange={(e) => setVm(e.target.value)} /></label>
          <p className="err" role="alert">{err}</p>
          <div className="acts">
            <button className="btn pri" type="submit">Add bot</button>
            <button className="btn" type="button" onClick={close}>Cancel</button>
          </div>
        </form>
      ) : (
        <button className="lnk" type="button" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add a bot</button>
      )}
    </div>
  );
}
