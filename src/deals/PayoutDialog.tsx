import { useEffect, useState, type FormEvent } from 'react';
import { deletePayout, savePayout } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dm, eur, parseNum } from '../lib/format';
import { g2g, payoutSplit, periodAt } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { KIND } from './ExpenseDialog';

/** Vlad records money withdrawn from G2G and picks which partners' expenses it returns. */
export function PayoutDialog({ open, payout, onClose }: { open: boolean; payout: Payout | null; onClose: () => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setAmt(payout ? String(payout.amount_eur) : '');
    setDate(payout?.date ?? today);
    setNote(payout?.note ?? '');
    setPicked(payout ? data.expenses.filter((x) => x.payout_id === payout.id).map((x) => x.id) : []);
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, payout?.id]);

  const people = ordered(data.profiles);
  const waiting = data.expenses
    .filter((x) => x.payout_id == null || (payout != null && x.payout_id === payout.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const chosen = waiting.filter((x) => picked.includes(x.id));
  const n = parseNum(amt);
  const split = n > 0 ? payoutSplit(n, chosen, periodAt(data.periods, date)) : null;
  const onG2G = g2g(data.deals, data.payouts).balance + (payout?.amount_eur ?? 0);
  const preview = split && [
    ...people.filter((p) => split.back[p.id]).map((p) => `${p.display_name} gets ${eur(split.back[p.id])} back`),
    `${eur(split.rest)} split: ` + people.map((p) => `${p.display_name} ${eur(split.parts[p.id] ?? 0)}`).join(' · '),
  ].join(' · ');

  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(n > 0)) return setErr('Enter the amount.');
    const cents = Math.round(n * 100) / 100;
    if (chosen.reduce((s, x) => s + x.amount_eur, 0) > cents) return setErr('The expenses you picked add up to more than the payout.');
    try {
      const id = await savePayout({ ...(payout ? { id: payout.id } : {}), date, amount_eur: cents, note: note.trim(), expense_ids: chosen.map((x) => x.id) });
      await reload();
      onClose();
      if (payout) toast.show(`Payout ${eur(cents)} updated`);
      else toast.show(`Payout ${eur(cents)} saved`, async () => {
        await deletePayout(id);
        await reload();
      });
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={submit} noValidate>
        <h2>{payout ? 'Edit payout' : 'New payout'}</h2>
        <div className="g2">
          <label>Amount received, €<input inputMode="decimal" autoComplete="off" placeholder="300.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <label>Date<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
        </div>
        <p className="hint">What reached your account, after all fees.</p>
        {n > onG2G && <p className="hint warn">That's more than the {eur(onG2G)} on G2G now.</p>}
        <fieldset className="picks">
          <legend>Return these expenses</legend>
          {waiting.length ? waiting.map((x) => (
            <label key={x.id}>
              <input type="checkbox" checked={picked.includes(x.id)} onChange={() => toggle(x.id)} />
              {`${dm(x.date)} · ${nameOf(data.profiles, x.paid_by)} · ${x.note || KIND[x.kind]} · ${eur(x.amount_eur)}`}
            </label>
          )) : <p className="mut">Nothing to return.</p>}
        </fieldset>
        <label>Note<input autoComplete="off" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {preview && <p className="hint">{preview}</p>}
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit">Save payout</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
