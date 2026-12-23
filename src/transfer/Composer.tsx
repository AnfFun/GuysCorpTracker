import { useEffect, useRef, useState, type FormEvent } from 'react';
import { plural } from '../lib/format';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { IMAGE_TYPES, MAX_IMAGE, MAX_TEXT, sendImage, sendText } from './api';
import { pastedImages } from './clipboard';

interface Shot {
  file: File;
  url: string;
}

/** Text and screenshots waiting to be sent. Ctrl+V works anywhere on the page, not only in the field. */
export function Composer({ onSent }: { onSent: () => Promise<void> }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());

  const add = (files: File[]) => {
    const bad = files.find((f) => !IMAGE_TYPES[f.type]) ? 'Only PNG, JPEG, WebP and GIF pictures can be sent.'
      : files.find((f) => f.size > MAX_IMAGE) ? 'A screenshot can be up to 10 MB.' : '';
    setErr(bad);
    const next = files.filter((f) => IMAGE_TYPES[f.type] && f.size <= MAX_IMAGE).map((file) => ({ file, url: URL.createObjectURL(file) }));
    next.forEach((s) => urls.current.add(s.url));
    setShots((old) => [...old, ...next]);
  };
  const drop = (s: Shot) => {
    URL.revokeObjectURL(s.url);
    urls.current.delete(s.url);
    setShots((old) => old.filter((x) => x !== s));
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const images = pastedImages(e.clipboardData);
      if (images.length) {
        e.preventDefault();
        add(images);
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
  const ready = !busy && (hasText || shots.length > 0);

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
      for (const s of shots) {
        await sendImage(s.file);
        drop(s);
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
          ref={field} rows={4} value={text} readOnly={busy} placeholder="Type, or paste a text or a screenshot"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
        />
      </label>
      {shots.length > 0 && (
        <ul className="tshots" aria-label="Screenshots to send">
          {shots.map((s, i) => (
            <li key={s.url}>
              <img src={s.url} alt={`Screenshot ${i + 1}`} />
              <button type="button" disabled={busy} aria-label={`Remove screenshot ${i + 1}`} onClick={() => drop(s)}><Icon name="del" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="err" role="alert">{err}</p>
      <div className="acts">
        <button className="btn pri" type="submit" disabled={!ready}>
          {busy ? 'Sending…' : shots.length ? `Send ${hasText ? 'text and ' : ''}${shots.length} ${plural(shots.length, ['screenshot', 'screenshots'])}` : 'Send'}
        </button>
        <button className="btn" type="button" disabled={busy} onClick={() => picker.current?.click()}>Choose screenshots</button>
        <input
          ref={picker} type="file" hidden multiple accept={Object.keys(IMAGE_TYPES).join(',')} aria-label="Screenshot files"
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }}
        />
      </div>
    </form>
  );
}
