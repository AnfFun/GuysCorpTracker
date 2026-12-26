import { useState, type FormEvent } from 'react';
import { Dialog } from '../shell/Dialog';
import { Dropdown } from '../ui/Dropdown';
import { STAGES, type Script } from './scripts';

export type Draft = Omit<Script, 'id' | 'position'>;

/** `script` is what the form starts from: an existing script, or an empty one. */
export function ScriptDialog({ script, isNew, onClose, onSave }: { script: Draft | null; isNew: boolean; onClose: () => void; onSave: (d: Draft) => Promise<void> }) {
  return <Dialog open={script !== null} onClose={onClose}>{script && <ScriptForm script={script} isNew={isNew} onClose={onClose} onSave={onSave} />}</Dialog>;
}

function ScriptForm({ script, isNew, onClose, onSave }: { script: Draft; isNew: boolean; onClose: () => void; onSave: (d: Draft) => Promise<void> }) {
  const [stage, setStage] = useState(script.stage);
  const [title, setTitle] = useState(script.title);
  const [body, setBody] = useState(script.body);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setErr('Enter a title.');
    if (!body.trim()) return setErr('Enter the message.');
    setErr('');
    setBusy(true);
    try {
      await onSave({ stage, title: title.trim(), body: body.trim() });
    } catch (x) {
      setErr(`Couldn't save: ${x instanceof Error ? x.message : String(x)}`);
      setBusy(false);
    }
  }

  return (
    <form className="dlg" onSubmit={(e) => void submit(e)} noValidate>
      <h2>{isNew ? 'New script' : 'Edit script'}</h2>
      <Dropdown label="Stage" value={stage} options={[...STAGES]} onChange={setStage} />
      <label>Title<input autoComplete="off" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Message<textarea rows={9} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <p className="hint">Write {'{Price}'} where a field to fill in goes, or {'{Minutes=20}'} to give it a starting value.</p>
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
