import { useRef, useState } from 'react';
import { useToast } from '../shell/Toast';
import { copyText } from '../transfer/clipboard';
import { pieces, SCRIPTS, type Script, type Values } from './scripts';

function ScriptItem({ script }: { script: Script }) {
  const toast = useToast();
  const [values, setValues] = useState<Values>({});
  const form = useRef<HTMLDivElement>(null);
  const parts = pieces(script, values);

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
    <li>
      <div className="sch"><h3>{script.title}</h3><button className="btn sm" type="button" aria-label={`Copy: ${script.title}`} onClick={() => void copy()}>Copy</button></div>
      {script.fields && (
        <div className="scf" ref={form}>
          {script.fields.map((f) => (
            <label key={f.key} className={f.key === 'item' ? 'wide' : undefined}>
              {f.label}
              <input
                autoComplete="off" inputMode={f.key === 'item' ? 'text' : 'decimal'} value={values[f.key] ?? f.value ?? ''}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      <p className="sct">{parts.map((p, i) => (p.missing ? <mark key={i}>{p.text}</mark> : p.text))}</p>
    </li>
  );
}

/** Ready messages for the chat with a buyer. */
export function ScriptsPage() {
  const panel = ({ stage, scripts }: (typeof SCRIPTS)[number]) => (
    <div className="pn" key={stage}>
      <div className="ph"><h2>{stage}</h2></div>
      <ul className="tlist">{scripts.map((s) => <ScriptItem key={s.title} script={s} />)}</ul>
    </div>
  );
  return (
    <section>
      <div className="vh">
        <div>
          <h1>Scripts</h1>
          <p className="sub">Ready messages for the chat with a buyer, in the order a deal goes. The batches themselves are written by the AH batch helper.</p>
        </div>
      </div>
      <div className="batch">
        <div className="bcol">{SCRIPTS.slice(0, 1).map(panel)}</div>
        <div className="bcol">{SCRIPTS.slice(1).map(panel)}</div>
      </div>
    </section>
  );
}
