import { useEffect, useState } from 'react';
import { useData } from '../data/DataProvider';
import { kyivDateOf, kyivTimeOf, kyivToday } from '../lib/dates';
import { fileSize, rel } from '../lib/format';
import { initialOf, nameOf } from '../lib/people';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { downloadFile, loadStored, type Transfer } from './api';
import { copyImage, copyText } from './clipboard';

type Pic = { blob: Blob; url: string };

/** The bucket is private, so the file is read with the partner's session and shown from memory. */
function usePicture(path: string | null) {
  const [pic, setPic] = useState<Pic | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    let url = '';
    setError('');
    loadStored(path).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPic({ blob, url });
      },
      (e) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, attempt]);
  return { pic, error, retry: () => setAttempt((n) => n + 1) };
}

export function TransferItem({ item, onDelete }: { item: Transfer; onDelete: (item: Transfer, file: Blob | null) => Promise<void> }) {
  const { data } = useData();
  const toast = useToast();
  const { pic, error, retry } = usePicture(item.image_path);
  const [busy, setBusy] = useState(false);
  const what = item.file_path ? 'file' : item.image_path ? 'screenshot' : 'text';
  const who = nameOf(data.profiles, item.created_by);
  const when = `${rel(kyivDateOf(item.created_at), kyivToday())}, ${kyivTimeOf(item.created_at)}`;

  async function copy() {
    try {
      await (item.body !== null ? copyText(item.body) : copyImage(pic!.blob));
      toast.show(item.body !== null ? 'Text copied' : 'Screenshot copied');
    } catch (x) {
      toast.show(`Couldn't copy: ${x instanceof Error ? x.message : String(x)}`);
    }
  }
  async function download() {
    try {
      await downloadFile(item.file_path!, item.file_name!);
    } catch (x) {
      toast.show(`Couldn't download: ${x instanceof Error ? x.message : String(x)}`);
    }
  }
  async function remove() {
    setBusy(true);
    // A file is not on the page yet, so it is read before it goes: without it there is no Undo.
    const file = item.file_path ? await loadStored(item.file_path).catch(() => null) : pic?.blob ?? null;
    await onDelete(item, file);
    setBusy(false);
  }

  return (
    <li>
      <div className="tby"><span className="rd sm" aria-hidden="true">{initialOf(data.profiles, item.created_by)}</span><b>{who}</b><span className="mut">{when}</span></div>
      {item.file_path ? <p className="tfile"><Icon name="file" size={22} /><b>{item.file_name}</b><span className="mut">{fileSize(item.file_size!)}</span></p>
        : item.body !== null ? <pre className="tbody" tabIndex={0}>{item.body}</pre>
        : pic ? <a className="tpic" href={pic.url} target="_blank" rel="noreferrer" aria-label="Open the screenshot full size"><img src={pic.url} alt={`Screenshot from ${who}, ${when}`} /></a>
          : error ? <p className="err">Couldn't load the screenshot: {error} <button className="lnk" type="button" onClick={retry}>Retry</button></p>
            : <div className="tpic wait mut">Loading…</div>}
      <div className="acts">
        {item.file_path
          ? <button className="btn sm" type="button" aria-label={`Download ${item.file_name}`} onClick={() => void download()}>Download</button>
          : <button className="btn sm" type="button" aria-label={`Copy ${what}`} disabled={!!item.image_path && !pic} onClick={() => void copy()}>Copy</button>}
        {pic && <a className="btn sm" href={pic.url} download={`screenshot-${item.image_path}`}>Download</a>}
        <div className="act"><button type="button" aria-label={`Delete ${what}`} disabled={busy} onClick={() => void remove()}><Icon name="del" size={18} /></button></div>
      </div>
    </li>
  );
}
