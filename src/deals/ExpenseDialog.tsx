import { useEffect, useState, type FormEvent } from 'react';
import { deleteRow, saveExpense } from '../data/api';
import { useData } from '../data/DataProvider';
import { useAuth } from '../auth/AuthProvider';
import { kyivToday } from '../lib/dates';
import { eur, parseNum } from '../lib/format';
import { ordered } from '../lib/people';
import type { Expense, ExpenseKind } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';

export const KIND: Record<ExpenseKind, string> = { sub: 'Subscription', inv: 'Investment', fee: 'G2G payout fee', other: 'Other' };
const TEAM = 'team';

export function ExpenseDialog({ open, expense, onClose }: { open: boolean; expense: Expense | null; onClose: () => void }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const today = kyivToday();
  const [note, setNote] = useState('');
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<ExpenseKind>('sub');
  const [by, setBy] = useState<string>(TEAM);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setNote(expense?.note ?? '');
    setAmt(expense ? String(expense.amount_eur) : '');
    setDate(expense?.date ?? today);
    setKind(expense?.kind ?? 'sub');
    setBy(expense ? expense.paid_by ?? TEAM : me?.id ?? TEAM);
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense?.id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseNum(amt);
    if (!note.trim()) return setErr('Say what the money was for.');
    if (!(n > 0)) return setErr('Enter the amount.');
    const row = { note: note.trim(), amount_eur: Math.round(n * 100) / 100, date, kind, paid_by: by === TEAM ? null : by };
    try {
      const saved = await saveExpense(expense ? { id: expense.id, ...row } : row);
      await reload();
      onClose();
      if (expense) toast.show(`Expense ${eur(row.amount_eur)} updated`);
      else toast.show(`Expense ${eur(row.amount_eur)} added`, async () => {
        await deleteRow('expenses', saved.id);
        await reload();
      });
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <form className="dlg" onSubmit={submit} noValidate>
        <h2>{expense ? 'Edit expense' : 'New expense'}</h2>
        <p className="hint">Subscriptions, accounts, servers and other money spent on the project. It comes off the top before the split.</p>
        <label>What for<input autoComplete="off" placeholder="e.g. Bot subscription, January" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="g2">
          <label>Amount, €<input inputMode="decimal" autoComplete="off" placeholder="24.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <label>Date<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
          <label>Type
            <select value={kind} onChange={(e) => setKind(e.target.value as ExpenseKind)}>
              <option value="sub">Subscription</option>
              <option value="inv">Investment</option>
              <option value="other">Other</option>
              {kind === 'fee' && <option value="fee">G2G payout fee</option>}
            </select>
          </label>
          <label>Paid by
            <select value={by} onChange={(e) => setBy(e.target.value)}>
              {ordered(data.profiles).map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
              <option value={TEAM}>G2G money</option>
            </select>
          </label>
        </div>
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit">{expense ? 'Save expense' : 'Add expense'}</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
