import { useState, type CSSProperties, type FormEvent } from 'react';
import { addBot, archiveBot, deleteBot, unarchiveBot } from '../data/api';
import { useData } from '../data/DataProvider';
import type { Bot } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';

const PAL = ['#d63c47', '#cfc7bd', '#8f8197', '#b5835f', '#6f93a6', '#9aa36d'];
const text = (x: unknown) => (x instanceof Error ? x.message : String(x));

/** The bots whose gold is sold: every deal belongs to one. Archiving takes a bot off the forms and keeps its deals. */
export function Bots() {
  const { data, reload } = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [vm, setVm] = useState('');
  const [err, setErr] = useState('');
  const bots = data.bots.filter((b) => !b.archived_at);

  const close = () => { setAdding(false); setName(''); setVm(''); setErr(''); };

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setErr('Enter the server and faction.');
    const line = data.lines[0];
    if (!line) return setErr('There is no line to add the bot to.');
    try {
      const b = await addBot({ line_id: line.id, name: name.trim(), vm: vm.trim() || null, color: PAL[bots.length % PAL.length] });
      await reload();
      close();
      toast.show(`${b.name} added`, async () => {
        await deleteBot(b.id);
        await reload();
      });
    } catch (x) {
      setErr(text(x));
    }
  }

  async function archive(b: Bot) {
    try {
      await archiveBot(b.id);
      await reload();
      toast.show(`${b.name} archived. Its deals stay.`, async () => {
        await unarchiveBot(b.id);
        await reload();
      });
    } catch (x) {
      toast.show(text(x));
    }
  }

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
