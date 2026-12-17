import { useEffect, useState, type FormEvent } from 'react';
import { deletePayout, savePayout } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { dm, eur, parseNum } from '../lib/format';
import { g2g, isShared, leftEur, payoutSplit, periodAt, roundEur, toCents, waitingShared } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Expense, Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { KIND } from './ExpenseDialog';
import { DatePicker } from '../ui/DatePicker';

/** Vlad records money withdrawn from G2G and picks which partners' expenses it returns. G2G's withdrawal fees are not counted. */
export function PayoutDialog({ open, payout, onClose }: { open: boolean; payout: Payout | null; onClose: () => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  // The Other expenses Vlad ticked, each with how much to return of it now, as typed.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmt(payout ? String(payout.amount_eur) : '');
    setDate(payout?.date ?? today);
    setNote(payout?.note ?? '');
    setPicked(payout ? Object.fromEntries(data.expenses.flatMap((x) => (x.returns ?? []).filter((r) => r.payout_id === payout.id).map((r) => [x.id, String(r.amount_eur)]))) : {});
    setErr('');
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, payout?.id]);

  const people = ordered(data.profiles);
  const byDate = (a: Expense, b: Expense) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  // Other spending Vlad can pick, with what is left of each; this payout's own part counts as not returned yet.
  const left = (x: Expense) => leftEur(x, payout?.id);
  const what = (x: Expense) => x.note || KIND[x.kind];
  const waiting = data.expenses.filter((x) => !isShared(x.kind) && left(x) > 0).sort(byDate);
  const typed = (x: Expense) => { const v = parseNum(picked[x.id]); return Number.isNaN(v) ? 0 : roundEur(v); };
  // What is ticked, at the amount to return now.
  const chosen = waiting.filter((x) => x.id in picked).map((x) => ({ ...x, amount_eur: typed(x) }));
  // Subscriptions and services go back by themselves: a new payout takes those waiting up to its date; an edited one
  // keeps those it returns (unless it now comes before them), and the ones waiting go to the next payout.
  const auto = (payout
    ? data.expenses.filter((x) => isShared(x.kind) && x.payout_id === payout.id && x.date <= date)
    : waitingShared(data.expenses, date)
  ).sort(byDate);
  // Money is compared in whole cents: 2.20 + 4.40 is 6.6000000000000005 in floating point.
  const cents = toCents;
  const n = parseNum(amt);
  const split = n > 0 ? payoutSplit(n, [...auto, ...chosen], periodAt(data.periods, date)) : null;
  // What Vlad can take out: the G2G balance, plus this payout's own amount when he is editing it.
  const onG2G = (toCents(g2g(data.deals, data.payouts).balance) + toCents(payout?.amount_eur ?? 0)) / 100;
  // What the payout gives back, in cents: when it is more than the amount, the split would go below zero.
  const backC = [...auto, ...chosen].reduce((s, x) => s + cents(x.amount_eur), 0);
  const over = n > 0 && backC > cents(n);
  const preview = split && !over && [
    ...people.filter((p) => split.back[p.id]).map((p) => `${p.display_name} gets ${eur(split.back[p.id])} back`),
    `${eur(split.rest)} split: ` + people.map((p) => `${p.display_name} ${eur(split.parts[p.id] ?? 0)}`).join(' · '),
  ].join(' · ');

  // Ticking fills in all that is left; Vlad can lower it.
  const toggle = (x: Expense) => setPicked(({ [x.id]: had, ...rest }) => (had !== undefined ? rest : { ...rest, [x.id]: String(left(x)) }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!(n > 0)) return setErr('Enter the amount.');
    const amount = cents(n) / 100;
    for (const x of waiting.filter((y) => y.id in picked)) {
      if (!(typed(x) > 0)) return setErr(`Enter how much to return of ${what(x)}.`);
      if (cents(typed(x)) > cents(left(x))) return setErr(`That's more than the ${eur(left(x))} left of ${what(x)}.`);
    }
    const autoC = auto.reduce((s, x) => s + cents(x.amount_eur), 0);
    if (autoC > cents(n)) return setErr(`Subscriptions and services waiting (${eur(autoC / 100)}) add up to more than this payout.`);
    if (autoC + chosen.reduce((s, x) => s + cents(x.amount_eur), 0) > cents(n)) return setErr('The expenses you picked add up to more than the payout.');
    setBusy(true);
    setErr('');
    try {
      const id = await savePayout({ ...(payout ? { id: payout.id } : {}), date, amount_eur: amount, note: note.trim(), returns: chosen.map((x) => ({ expense_id: x.id, amount_eur: x.amount_eur })) });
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
        </div>
        <p className="hint">What you take out of G2G. Its withdrawal fees are not counted: what reaches each of you is what it is.</p>
        {cents(n) > cents(onG2G) && <p className="hint warn">That's more than the {eur(onG2G)} on G2G now.</p>}
        <fieldset className="picks">
          <legend>Return these expenses</legend>
          {waiting.length ? waiting.map((x) => (
            <div className="pick" key={x.id}>
              <label>
                <input type="checkbox" checked={x.id in picked} onChange={() => toggle(x)} />
                {`${dm(x.date)} · ${nameOf(data.profiles, x.paid_by)} · ${what(x)} · ${eur(left(x))}`}
              </label>
              {x.id in picked && (
                <label className="retl">Return now, €
                  <input className="ret" aria-label={`Return now: ${what(x)}`} inputMode="decimal" autoComplete="off"
                    value={picked[x.id]} onChange={(e) => setPicked((s) => ({ ...s, [x.id]: e.target.value }))} />
                </label>
              )}
            </div>
          )) : <p className="mut">Nothing to return.</p>}
        </fieldset>
        {auto.length > 0 && (
          <p className="hint">{'Returned automatically: ' + auto.map((x) => `${nameOf(data.profiles, x.paid_by)} · ${x.note || KIND[x.kind]} ${eur(x.amount_eur)}`).join(', ')}</p>
        )}
        <label>Note<input autoComplete="off" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {over && <p className="hint warn">{`Returning ${eur(backC / 100)} is more than the ${eur(n)} withdrawn.`}</p>}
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
