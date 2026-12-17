import { useEffect, useState, type FormEvent } from 'react';
import { deleteRow, saveExpense } from '../data/api';
import { useData } from '../data/DataProvider';
import { useAuth } from '../auth/AuthProvider';
import { kyivToday } from '../lib/dates';
import { eur, parseNum } from '../lib/format';
import { roundEur } from '../lib/money';
import { ordered } from '../lib/people';
import type { Expense, ExpenseKind } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';

export const KIND: Record<ExpenseKind, string> = { sub: 'Subscription', services: 'Services', other: 'Other', fee: 'G2G payout fee' };
const SHARED_HINT = "A shared cost: it comes off everyone's share right away and goes back to whoever paid in the next payout.";
const OTHER_HINT = 'Shows as “invested” for whoever paid, and goes back when Vlad picks it in a payout.';

export function ExpenseDialog({ open, expense, onClose }: { open: boolean; expense: Expense | null; onClose: () => void }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const today = kyivToday();
  const [note, setNote] = useState('');
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<ExpenseKind>('sub');
  const people = ordered(data.profiles);
  const [by, setBy] = useState<string>('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setNote(expense?.note ?? '');
    setAmt(expense ? String(expense.amount_eur) : '');
    setDate(expense?.date ?? today);
    setKind(expense?.kind ?? 'sub');
    setBy(expense?.paid_by ?? me?.id ?? people[0]?.id ?? '');
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense?.id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseNum(amt);
    if (!note.trim()) return setErr('Say what the money was for.');
    if (!(n > 0)) return setErr('Enter the amount.');
    const row = { note: note.trim(), amount_eur: roundEur(n), date, kind, paid_by: by };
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
        <p className="hint">{kind === 'sub' || kind === 'services' ? SHARED_HINT : OTHER_HINT}</p>
        <label>What for<input autoComplete="off" placeholder="e.g. Bot subscription, January" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="g2">
          <label>Amount, €<input inputMode="decimal" autoComplete="off" placeholder="24.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <DatePicker label="Date" value={date} max={today} clearable={false} onChange={(d) => setDate(d || today)} />
          <Dropdown<ExpenseKind>
            label="Type" value={kind} onChange={setKind}
            options={[{ value: 'sub', label: KIND.sub }, { value: 'services', label: KIND.services }, { value: 'other', label: KIND.other }, ...(kind === 'fee' ? [{ value: 'fee' as const, label: KIND.fee }] : [])]}
          />
          <Dropdown label="Paid by" value={by} options={people.map((p) => ({ value: p.id, label: p.display_name }))} onChange={setBy} />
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
