import { useEffect, useRef, useState, type FormEvent } from 'react';
import { undoing } from '../data/actions';
import { useData } from '../data/DataProvider';
import { useAuth } from '../auth/AuthProvider';
import { kyivToday } from '../lib/dates';
import { parseNum } from '../lib/format';
import { KIND } from '../lib/kinds';
import { isShared } from '../lib/money';
import { ordered } from '../lib/people';
import type { Expense, ExpenseKind } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';
import { expenseProblem, storeExpense, type ExpenseDraft } from './expenseActions';

export { KIND };
const SHARED_HINT = "A shared cost: it comes off everyone's share right away and goes back to whoever paid in the next payout.";
const OTHER_HINT = 'Shows as “invested” for whoever paid, and goes back when Vlad picks it in a payout.';

interface Props {
  open: boolean;
  expense: Expense | null;
  /** What the fields open on instead of the expense's own values, or of an empty form. */
  draft?: ExpenseDraft;
  onClose: () => void;
  onSaved?: (saved: Expense) => void;
  /** Undo was pressed in the toast that follows. */
  onUndone?: () => void;
}

export function ExpenseDialog({ open, expense, draft, onClose, onSaved, onUndone }: Props) {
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
  const [busy, setBusy] = useState(false);
  /** The same, known at once: the second of two quick presses comes before the button is drawn disabled. */
  const saving = useRef(false);

  useEffect(() => {
    if (!open) return;
    const from = draft ?? (expense && { note: expense.note, amount: expense.amount_eur, date: expense.date, kind: expense.kind, paid_by: expense.paid_by });
    setNote(from?.note ?? '');
    setAmt(from ? String(from.amount) : '');
    setDate(from?.date ?? today);
    setKind(from?.kind ?? 'sub');
    setBy(from?.paid_by ?? me?.id ?? people[0]?.id ?? '');
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense?.id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const entered = { note, amount: parseNum(amt), date, kind, paid_by: by };
    const problem = expenseProblem(entered);
    if (saving.current) return;
    if (problem) return setErr(problem);
    saving.current = true;
    setBusy(true);
    try {
      const saved = await storeExpense(entered, expense, { reload, show: undoing(toast.show, onUndone) });
      onClose();
      onSaved?.(saved);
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
        <h2>{expense ? 'Edit expense' : 'New expense'}</h2>
        <p className="hint">{isShared(kind) ? SHARED_HINT : OTHER_HINT}</p>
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
          <button className="btn pri" type="submit" disabled={busy} aria-busy={busy}>{expense ? 'Save expense' : 'Add expense'}</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
