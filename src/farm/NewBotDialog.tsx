import { useEffect, useState, type FormEvent } from 'react';
import { addBot, deleteBot } from '../data/api';
import { useData } from '../data/DataProvider';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';

export const PAL = ['#d63c47', '#cfc7bd', '#8f8197', '#b5835f', '#6f93a6', '#9aa36d'];

export function NewBotDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (botId: string) => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [vm, setVm] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setVm('');
      setErr('');
    }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setErr('Enter the server and faction.');
    const line = data.lines[0];
    if (!line) return setErr('There is no line to add the bot to.');
    const active = data.bots.filter((b) => !b.archived_at).length;
    try {
      const b = await addBot({ line_id: line.id, name: name.trim(), vm: vm.trim() || null, color: PAL[active % PAL.length] });
      await reload();
      onClose();
      onAdded(b.id);
      toast.show(`Station ${b.name} added`, async () => {
        await deleteBot(b.id);
        await reload();
      });
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={submit} noValidate>
        <h2>New station: bot</h2>
        <label>Server and faction<input autoComplete="off" placeholder="Horde-PvP-Europe" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>VM (Hyper-V)<input autoComplete="off" placeholder="Project_12345678" value={vm} onChange={(e) => setVm(e.target.value)} /></label>
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit">Add bot</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
