import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dmy, parseNum } from '../lib/format';
import { currentPeriod } from '../lib/money';
import { ordered } from '../lib/people';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { Bots } from './Bots';
import { sharesProblem, storeShares } from './settingsActions';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const people = ordered(data.profiles);
  const cur = currentPeriod(data.periods, kyivToday());
  const owner = people.find((p) => p.is_owner);
  const canEdit = !!me?.is_owner;
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setVals(Object.fromEntries(people.map((p) => [p.id, String(cur?.parts[p.id] ?? 0)])));
      setErr('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const parts = Object.fromEntries(people.map((p) => [p.id, parseNum(vals[p.id] ?? '')]));
  const problem = sharesProblem(parts);
  const earlier = [...data.periods].filter((p) => p.id !== cur?.id).sort((a, b) => b.starts_on.localeCompare(a.starts_on));
  const line = (parts: Record<string, number>) => people.map((p) => `${p.display_name} ${pctFmt.format(parts[p.id] ?? 0)}%`).join(', ');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!canEdit || problem || busy) return;
    setBusy(true);
    setErr('');
    try {
      await storeShares(parts, { reload, show: toast.show });
      onClose();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={save} noValidate>
        <h2>Settings</h2>
        <h2>Shares, %</h2>
        <div className="g2">
          {people.map((p) => (
            <label key={p.id}>
              {p.display_name}
              <input inputMode="decimal" autoComplete="off" readOnly={!canEdit} value={vals[p.id] ?? ''} onChange={(e) => setVals({ ...vals, [p.id]: e.target.value })} />
            </label>
          ))}
        </div>
        {canEdit ? (
          <>
            <p className="hint">{problem ?? 'Total: 100%'}</p>
            <p className="hint">New shares apply from today. Profit earned before today stays split by the old shares.</p>
          </>
        ) : (
          <p className="hint">Only {owner?.display_name ?? 'the owner'} can change shares.</p>
        )}
        {cur && <p className="hint">Current shares since {dmy(cur.starts_on)}</p>}
        {earlier.length > 0 && (
          <ul className="hint periods">
            {earlier.map((p) => <li key={p.id}>From {dmy(p.starts_on)}: {line(p.parts)}</li>)}
          </ul>
        )}
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          {canEdit ? (
            <>
              <button className="btn pri" type="submit" disabled={!!problem || busy} aria-busy={busy}>Save</button>
              <button className="btn" type="button" onClick={onClose}>Cancel</button>
            </>
          ) : (
            <button className="btn" type="button" onClick={onClose}>Close</button>
          )}
        </div>
      </form>
      <Bots />
    </Dialog>
  );
}
