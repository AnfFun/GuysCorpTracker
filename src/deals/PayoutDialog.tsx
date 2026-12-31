import { useEffect, useRef, useState, type FormEvent } from 'react';
import { undoing } from '../data/actions';
import type { AllData } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dm, eur, parseNum } from '../lib/format';
import { leftEur, roundEur, toCents } from '../lib/money';
import { nameOf } from '../lib/people';
import { PLATFORM_OPTIONS, platformName } from '../lib/platforms';
import type { Expense, Payout, Platform } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { draftOfPayout, payoutPlan, storePayout, whatOf, type PayoutDraft } from './payoutActions';
import { PayoutSplit } from './PayoutSplit';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';

interface Props {
  open: boolean;
  payout: Payout | null;
  /** What the fields open on instead of the payout's own values, or of an empty form. */
  draft?: PayoutDraft;
  onClose: () => void;
  /** With the data as it was before: a saved payout has already taken the expenses it returned. */
  onSaved?: (saved: PayoutDraft, before: AllData) => void;
  /** Undo was pressed in the toast that follows. */
  onUndone?: () => void;
}

/** Vlad records money withdrawn from one platform and picks which partners' expenses it returns. The platform's
 *  withdrawal fees are not counted. */
export function PayoutDialog({ open, payout, draft, onClose, onSaved, onUndone }: Props) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const [platform, setPlatform] = useState<Platform>('g2g');
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  // The Other expenses Vlad ticked, each with how much to return of it now, as typed.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    if (!open) return;
    const from = draft ?? (payout && draftOfPayout(payout, data));
    setPlatform(from?.platform ?? 'g2g');
    setAmt(from ? String(from.amount) : '');
    setDate(from?.date ?? today);
    setNote(from?.note ?? '');
    setPicked(Object.fromEntries((from?.returns ?? []).map((r) => [r.expense_id, String(r.amount_eur)])));
    setErr('');
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, payout?.id]);

  // Other spending Vlad can pick, with what is left of each; this payout's own part counts as not returned yet.
  const left = (x: Expense) => leftEur(x, payout?.id);
  const typed = (id: string) => { const v = parseNum(picked[id]); return Number.isNaN(v) ? 0 : roundEur(v); };
  const n = parseNum(amt);
  const plan = (returns: PayoutDraft['returns']) => payoutPlan({ platform, amount: n, date, note, returns }, payout, data);
  const { waiting } = plan([]);
  const returns = waiting.filter((x) => x.id in picked).map((x) => ({ expense_id: x.id, amount_eur: typed(x.id) }));
  const { auto, there, back, split, problem } = plan(returns);
  // More to give back than was withdrawn: the split would go below zero.
  const over = n > 0 && toCents(back) > toCents(n);

  // Ticking fills in all that is left; Vlad can lower it.
  const toggle = (x: Expense) => setPicked(({ [x.id]: had, ...rest }) => (had !== undefined ? rest : { ...rest, [x.id]: String(left(x)) }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving.current) return;
    if (problem) return setErr(problem);
    saving.current = true;
    setBusy(true);
    setErr('');
    try {
      const entered = { platform, amount: roundEur(n), date, note: note.trim(), returns }, before = data;
      await storePayout(entered, payout, { reload, show: undoing(toast.show, onUndone) });
      onClose();
      onSaved?.(entered, before);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={submit} noValidate>
        <h2>{payout ? 'Edit payout' : 'New payout'}</h2>
        <Dropdown label="Platform" value={platform} options={PLATFORM_OPTIONS} onChange={setPlatform} />
        <div className="platnow" data-testid="platform-now">
          <span>{payout ? 'Available for this payout' : `On ${platformName(platform)} now`}</span>
          <b>{eur(there)}</b>
          {there > 0 && (
            <button type="button" className="lnk" aria-label={`Use all ${eur(there)}`} onClick={() => setAmt(String(there))}>Use all</button>
          )}
        </div>
        <div className="g2">
          <label>Amount withdrawn, €<input inputMode="decimal" autoComplete="off" placeholder="300.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <DatePicker label="Date" value={date} max={today} clearable={false} onChange={(d) => setDate(d || today)} />
        </div>
        <p className="hint">What you take out of the platform. Its withdrawal fees are not counted: what reaches each of you is what it is.</p>
        {toCents(n) > toCents(there) && <p className="hint warn">{`That's more than the ${eur(there)} on ${platformName(platform)} now.`}</p>}
        <fieldset className="picks">
          <legend>Return these expenses</legend>
          {waiting.length ? waiting.map((x) => (
            <div className="pick" key={x.id}>
              <label>
                <input type="checkbox" checked={x.id in picked} onChange={() => toggle(x)} />
                {`${dm(x.date)} · ${nameOf(data.profiles, x.paid_by)} · ${whatOf(x)} · ${eur(left(x))}`}
              </label>
              {x.id in picked && (
                <label className="retl">Return now, €
                  <input className="ret" aria-label={`Return now: ${whatOf(x)}`} inputMode="decimal" autoComplete="off"
                    value={picked[x.id]} onChange={(e) => setPicked((s) => ({ ...s, [x.id]: e.target.value }))} />
                </label>
              )}
            </div>
          )) : <p className="mut">No Other spending waits to be returned.</p>}
        </fieldset>
        {auto.length > 0 && (
          <p className="hint">{'Returned automatically: ' + auto.map((x) => `${nameOf(data.profiles, x.paid_by)} · ${whatOf(x)} ${eur(x.amount_eur)}`).join(', ')}</p>
        )}
        <label>Note<input autoComplete="off" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {over && <p className="hint warn">{`Returning ${eur(back)} is more than the ${eur(n)} withdrawn.`}</p>}
        {split && <PayoutSplit split={split} profiles={data.profiles} />}
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit" disabled={busy} aria-busy={busy}>Save payout</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
