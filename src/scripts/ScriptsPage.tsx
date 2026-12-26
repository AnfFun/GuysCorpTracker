import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../shell/Toast';
import { copyText } from '../transfer/clipboard';
import { Icon } from '../ui/Icon';
import { addScript, changeScript, deleteScript, loadScripts } from './api';
import { ScriptDialog, type Draft } from './ScriptDialog';
import { fieldsOf, matches, pieces, STAGES, type Script, type Stage, type Values } from './scripts';

const message = (x: unknown): string => (x instanceof Error ? x.message : String(x));

function ScriptItem({ script, onEdit, onDelete }: { script: Script; onEdit: () => void; onDelete: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState<Values>({});
  const form = useRef<HTMLDivElement>(null);
  const fields = Object.entries(fieldsOf(script.body)), parts = pieces(script.body, values);

  async function copy() {
    if (parts.some((p) => p.missing)) {
      [...form.current!.querySelectorAll('input')].find((i) => !i.value.trim())?.focus();
      return toast.show('Fill in the fields first');
    }
    try {
      await copyText(parts.map((p) => p.text).join(''));
      toast.show('Message copied');
    } catch {
      toast.show("Couldn't copy: select the text and press Ctrl+C");
    }
  }

  return (
    <li className="pn">
      <div className="sch">
        <h3>{script.title}</h3>
        <div className="act">
          <button type="button" aria-label={`Edit: ${script.title}`} onClick={onEdit}><Icon name="edit" size={18} /></button>
          <button type="button" aria-label={`Delete: ${script.title}`} onClick={onDelete}><Icon name="del" size={18} /></button>
        </div>
        <button className="btn sm" type="button" aria-label={`Copy: ${script.title}`} onClick={() => void copy()}>Copy</button>
      </div>
      {fields.length > 0 && (
        <div className="scf" ref={form}>
          {fields.map(([label, start]) => (
            <label key={label}>{label}<input autoComplete="off" value={values[label] ?? start} onChange={(e) => setValues({ ...values, [label]: e.target.value })} /></label>
          ))}
        </div>
      )}
      <p className="sct">{parts.map((p, i) => (p.missing ? <mark key={i}>{p.text}</mark> : p.text))}</p>
    </li>
  );
}

/** Ready messages for the chat with a buyer, shared by the partners. */
export function ScriptsPage() {
  const toast = useToast();
  const [scripts, setScripts] = useState<Script[] | null>(null);
  const [error, setError] = useState('');
  /** One stage at a time, so the page stays short; a search looks through all of them. */
  const [view, setView] = useState<Stage | 'all'>('start');
  const [query, setQuery] = useState('');
  /** What the dialog edits: a script, or a new one for a stage. */
  const [editing, setEditing] = useState<Script | Draft | null>(null);

  const load = useCallback(async () => {
    try {
      setScripts(await loadScripts());
      setError('');
    } catch (x) {
      setError(message(x));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const last = (stage: Stage) => Math.max(0, ...(scripts ?? []).filter((s) => s.stage === stage).map((s) => s.position));
  async function save(d: Draft) {
    const old = editing && 'id' in editing ? editing : null;
    // A script that is new to its stage goes to the end of it.
    const position = old?.stage === d.stage ? old.position : last(d.stage) + 1;
    await (old ? changeScript({ ...d, id: old.id, position }) : addScript({ ...d, position }));
    setEditing(null);
    if (view !== 'all') setView(d.stage);
    if (!old) setQuery('');
    await load();
    toast.show(old ? 'Script saved' : 'Script added', old ? async () => { await changeScript(old); await load(); } : undefined);
  }
  async function remove(s: Script) {
    try {
      await deleteScript(s.id);
      await load();
      toast.show('Script deleted', async () => { await addScript(s); await load(); });
    } catch (x) {
      toast.show(`Couldn't delete: ${message(x)}`);
    }
  }

  const q = query.trim();
  const found = (scripts ?? []).filter((s) => !q || matches(s, q));
  const shown = q ? 'all' : view;
  const stages = STAGES.filter((s) => (q ? found.some((x) => x.stage === s.value) : shown === 'all' || shown === s.value));
  const open = (v: Stage | 'all') => {
    setView(v);
    setQuery('');
  };

  return (
    <section>
      <div className="vh">
        <div>
          <h1>Scripts</h1>
          <p className="sub">Ready messages for the chat with a buyer, in the order a deal goes. All three partners see and edit the same texts. The batches themselves are written by the AH batch helper.</p>
        </div>
        <button className="btn" type="button" disabled={!scripts} onClick={() => setEditing({ stage: view === 'all' ? 'start' : view, title: '', body: '' })}><Icon name="plus" size={18} />New script</button>
      </div>
      {error && <p className="err" role="alert">Couldn't load the scripts: {error} <button className="lnk" type="button" onClick={() => void load()}>Retry</button></p>}
      {!scripts && !error && <p className="empty" aria-busy="true">Loading…</p>}
      {scripts && (
        <>
          <div className="scnav">
            <div className="chips" role="group" aria-label="Sections">
              {[...STAGES, { value: 'all' as const, label: 'All' }].map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={shown === value} onClick={() => open(value)}>
                  {label} <small>{value === 'all' ? found.length : found.filter((s) => s.stage === value).length}</small>
                </button>
              ))}
            </div>
            <input
              type="search" aria-label="Search scripts" placeholder="Search all scripts" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            />
          </div>
          {stages.map(({ value, label }) => {
            const mine = found.filter((s) => s.stage === value);
            return (
              <div key={value} className="scgroup">
                {shown === 'all' && <h2>{label}</h2>}
                {mine.length
                  ? <ul aria-label={label}>{mine.map((s) => <ScriptItem key={s.id} script={s} onEdit={() => setEditing(s)} onDelete={() => void remove(s)} />)}</ul>
                  : <p className="empty">No scripts here yet.</p>}
              </div>
            );
          })}
          {q && !found.length && <p className="empty" role="status">Nothing found for “{q}”.</p>}
        </>
      )}
      <ScriptDialog script={editing} isNew={!!editing && !('id' in editing)} onClose={() => setEditing(null)} onSave={save} />
    </section>
  );
}
