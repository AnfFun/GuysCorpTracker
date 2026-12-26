import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fileSize, plural } from '../lib/format';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { IMAGE_TYPES, MAX_FILE, MAX_TEXT, isScreenshot, sendFile, sendImage, sendText } from './api';
import { pastedFiles } from './clipboard';

/** `url` is the preview; only a screenshot has one. */
interface Added {
  file: File;
  url: string | null;
}

const listed = (parts: string[]): string => parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];

/** Text, screenshots and files waiting to be sent. Ctrl+V works anywhere on the page, not only in the field. */
export function Composer({ onSent }: { onSent: () => Promise<void> }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [added, setAdded] = useState<Added[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const shotPicker = useRef<HTMLInputElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());

  const add = (files: File[]) => {
    // A pasted folder arrives as a file with nothing in it.
    setErr(files.some((f) => f.size > MAX_FILE) ? 'A file can be up to 50 MB.'
      : files.some((f) => f.size === 0) ? "An empty file or a folder can't be sent. Put a folder in a ZIP first." : '');
    const next = files.filter((f) => f.size > 0 && f.size <= MAX_FILE)
      .map((file) => ({ file, url: isScreenshot(file) ? URL.createObjectURL(file) : null }));
    next.forEach((a) => a.url && urls.current.add(a.url));
    setAdded((old) => [...old, ...next]);
  };
  const drop = (a: Added) => {
    if (a.url) {
      URL.revokeObjectURL(a.url);
      urls.current.delete(a.url);
    }
    setAdded((old) => old.filter((x) => x !== a));
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const files = pastedFiles(e.clipboardData);
      if (files.length) {
        e.preventDefault();
        add(files);
      } else if (!(e.target as Element).closest?.('input, textarea')) {
        const t = e.clipboardData?.getData('text/plain');
        if (!t) return;
        e.preventDefault();
        setText((old) => old + t);
        field.current?.focus();
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const hasText = text.trim() !== '';
  const ready = !busy && (hasText || added.length > 0);
  const shots = added.filter((a) => a.url);
  const files = added.filter((a) => !a.url);
  const what = listed([
    ...(hasText ? ['text'] : []),
    ...(shots.length ? [`${shots.length} ${plural(shots.length, ['screenshot', 'screenshots'])}`] : []),
    ...(files.length ? [`${files.length} ${plural(files.length, ['file', 'files'])}`] : []),
  ]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (!ready) return;
    if (text.length > MAX_TEXT) return setErr('A text can be up to 100,000 characters. Send it in parts.');
    setErr('');
    setBusy(true);
    try {
      // What has been sent leaves the form at once, so a retry after an error never sends it twice.
      if (hasText) {
        await sendText(text);
        setText('');
      }
      for (const a of added) {
        await (a.url ? sendImage(a.file) : sendFile(a.file));
        drop(a);
      }
      toast.show('Sent');
    } catch (x) {
      setErr(`Couldn't send: ${x instanceof Error ? x.message : String(x)}`);
    } finally {
      setBusy(false);
      await onSent();
    }
  }

  return (
    <form className="pn tsend" onSubmit={(e) => void send(e)} noValidate>
      <label>
        Text
        <textarea
          ref={field} rows={4} value={text} readOnly={busy} placeholder="Type, or paste a text, a screenshot or a file"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
        />
      </label>
      {shots.length > 0 && (
        <ul className="tshots" aria-label="Screenshots to send">
          {shots.map((s, i) => (
            <li key={s.url}>
              <img src={s.url!} alt={`Screenshot ${i + 1}`} />
              <button type="button" disabled={busy} aria-label={`Remove screenshot ${i + 1}`} onClick={() => drop(s)}><Icon name="del" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="tfiles" aria-label="Files to send">
          {files.map((a, i) => (
            <li key={i} className="tfile">
              <Icon name="file" size={22} /><b>{a.file.name}</b><span className="mut">{fileSize(a.file.size)}</span>
              <div className="act"><button type="button" disabled={busy} aria-label={`Remove ${a.file.name}`} onClick={() => drop(a)}><Icon name="del" size={18} /></button></div>
            </li>
          ))}
        </ul>
      )}
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit" disabled={!ready}>
          {busy ? 'Sending…' : added.length ? `Send ${what}` : 'Send'}
        </button>
        <button className="btn" type="button" disabled={busy} onClick={() => shotPicker.current?.click()}>Choose screenshots</button>
        <button className="btn" type="button" disabled={busy} onClick={() => filePicker.current?.click()}>Choose files</button>
        <input
          ref={shotPicker} type="file" hidden multiple accept={Object.keys(IMAGE_TYPES).join(',')} aria-label="Screenshot files"
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }}
        />
        <input
          ref={filePicker} type="file" hidden multiple aria-label="Files"
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }}
        />
      </div>
    </form>
  );
}
