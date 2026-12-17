import { useEffect, useState, type FormEvent } from 'react';
import { deletePayout, savePayout } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dm, eur, parseNum } from '../lib/format';
import { g2g, payoutSplit, periodAt, roundEur, toCents, withdrawalFee } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { KIND } from './ExpenseDialog';
import { DatePicker } from '../ui/DatePicker';

/** Vlad records money withdrawn from G2G with G2G's withdrawal fee, and picks which partners' expenses it returns. */
export function PayoutDialog({ open, payout, onClose }: { open: boolean; payout: Payout | null; onClose: () => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const [amt, setAmt] = useState('');
  const [pct, setPct] = useState('');
  const [fixed, setFixed] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmt(payout ? String(payout.amount_eur) : '');
    // A new payout starts with the fee of the latest one: Vlad usually withdraws the same way.
    const last = payout ?? [...data.payouts].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
    setPct(last?.fee_pct != null ? String(last.fee_pct) : '');
    setFixed(last?.fee_fixed_eur != null ? String(last.fee_fixed_eur) : '');
    setDate(payout?.date ?? today);
    setNote(payout?.note ?? '');
    setPicked(payout ? data.expenses.filter((x) => x.payout_id === payout.id).map((x) => x.id) : []);
    setErr('');
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, payout?.id]);

  const people = ordered(data.profiles);
  const waiting = data.expenses
    .filter((x) => x.payout_id == null || (payout != null && x.payout_id === payout.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const chosen = waiting.filter((x) => picked.includes(x.id));
  // Money is compared in whole cents: 2.20 + 4.40 is 6.6000000000000005 in floating point.
  const cents = toCents;
  const n = parseNum(amt);
  const optional = (v: string) => (v.trim() ? roundEur(parseNum(v)) : null);
  const feePct = optional(pct), feeFixed = optional(fixed);
  const feeOk = !Number.isNaN(feePct ?? 0) && !Number.isNaN(feeFixed ?? 0);
  const fee = n > 0 && feeOk ? withdrawalFee(n, feePct, feeFixed) : 0;
  const received = (cents(n) - cents(fee)) / 100;
  const split = n > 0 && received > 0 ? payoutSplit(received, chosen, periodAt(data.periods, date)) : null;
  // What Vlad can take out: the G2G balance, plus this payout's own amount when he is editing it.
  const onG2G = (toCents(g2g(data.deals, data.payouts).balance) + toCents(payout?.amount_eur ?? 0)) / 100;
  const preview = split && [
    ...people.filter((p) => split.back[p.id]).map((p) => `${p.display_name} gets ${eur(split.back[p.id])} back`),
    `${eur(split.rest)} split: ` + people.map((p) => `${p.display_name} ${eur(split.parts[p.id] ?? 0)}`).join(' · '),
  ].join(' · ');

  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!(n > 0)) return setErr('Enter the amount.');
    if (!feeOk) return setErr('Enter the fee as a number, or leave it empty.');
    const amount = cents(n) / 100;
    if (!(received > 0)) return setErr('The fee takes the whole payout.');
    if (chosen.reduce((s, x) => s + cents(x.amount_eur), 0) > cents(received)) return setErr('The expenses you picked add up to more than the payout.');
    setBusy(true);
    setErr('');
    try {
      const id = await savePayout({ ...(payout ? { id: payout.id } : {}), date, amount_eur: amount, fee_pct: feePct, fee_fixed_eur: feeFixed, note: note.trim(), expense_ids: chosen.map((x) => x.id) });
      await reload();
      onClose();
      if (payout) toast.show(`Payout ${eur(amount)} updated`);
      else toast.show(`Payout ${eur(amount)} saved`, async () => {
        await deletePayout(id);
        await reload();
      });
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={submit} noValidate>
        <h2>{payout ? 'Edit payout' : 'New payout'}</h2>
        <div className="g2gnow" data-testid="g2g-now">
          <span>{payout ? 'Available for this payout' : 'On G2G now'}</span>
          <b>{eur(onG2G)}</b>
          {onG2G > 0 && (
            <button type="button" className="lnk" aria-label={`Use all ${eur(onG2G)}`} onClick={() => setAmt(String(onG2G))}>Use all</button>
          )}
        </div>
        <div className="g2">
          <label>Amount withdrawn, €<input inputMode="decimal" autoComplete="off" placeholder="300.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <DatePicker label="Date" value={date} max={today} clearable={false} onChange={(d) => setDate(d || today)} />
          <label>Fee, %<input inputMode="decimal" autoComplete="off" placeholder="Optional" value={pct} onChange={(e) => setPct(e.target.value)} /></label>
          <label>Fixed fee, €<input inputMode="decimal" autoComplete="off" placeholder="Optional" value={fixed} onChange={(e) => setFixed(e.target.value)} /></label>
        </div>
        <p className="hint">What you take out of G2G, and G2G's fee for the way you withdraw it. An empty fee counts as none.</p>
        {fee > 0 && <p className="hint">Fee {eur(fee)} · received {eur(received)}</p>}
        {cents(n) > cents(onG2G) && <p className="hint warn">That's more than the {eur(onG2G)} on G2G now.</p>}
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
          <button className="btn pri" type="submit" disabled={busy} aria-busy={busy}>Save payout</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
