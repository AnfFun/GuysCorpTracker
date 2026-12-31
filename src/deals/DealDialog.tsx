import { useEffect, useRef, useState, type FormEvent } from 'react';
import { undoing } from '../data/actions';
import { useData } from '../data/DataProvider';
import { kyivDateOf, kyivToday } from '../lib/dates';
import { parseNum, whereN } from '../lib/format';
import { PLATFORM_OPTIONS } from '../lib/platforms';
import type { Deal, Platform } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';
import { dealProblem, storeDeal, type DealDraft } from './dealActions';

interface Props {
  open: boolean;
  deal: Deal | null;
  /** What the fields open on instead of the deal's own values, or of an empty form. */
  draft?: DealDraft;
  onClose: () => void;
  onSaved?: (saved: Deal) => void;
  /** Undo was pressed in the toast that follows. */
  onUndone?: () => void;
}

export function DealDialog({ open, deal, draft, onClose, onSaved, onUndone }: Props) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const bots = data.bots.filter((b) => !b.archived_at || b.id === (draft ?? deal)?.bot_id);
  const [bot, setBot] = useState('');
  const [platform, setPlatform] = useState<Platform>('g2g');
  const [date, setDate] = useState(today);
  const [qty, setQty] = useState('');
  const [amt, setAmt] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  /** The same, known at once: the second of two quick presses comes before the button is drawn disabled. */
  const saving = useRef(false);

  useEffect(() => {
    if (!open) return;
    const from = draft ?? (deal && { bot_id: deal.bot_id, platform: deal.platform, date: kyivDateOf(deal.occurred_at), gold: deal.gold_qty, amount: deal.amount_eur });
    setBot(from?.bot_id ?? bots[0]?.id ?? '');
    setPlatform(from?.platform ?? 'g2g');
    setDate(from?.date ?? today);
    setQty(from ? String(from.gold) : '');
    setAmt(from ? String(from.amount) : '');
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const entered = { bot_id: bot, platform, date, gold: parseNum(qty), amount: parseNum(amt) };
    const problem = dealProblem(entered);
    if (saving.current) return;
    if (problem) return setErr(problem);
    saving.current = true;
    setBusy(true);
    try {
      const saved = await storeDeal(entered, deal, { reload, show: undoing(toast.show, onUndone) });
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
        <h2>{deal ? 'Edit deal' : 'New deal'}</h2>
        <p className="hint">Pick the bot and the platform, enter how much gold the deal was for and the final amount that reached the platform after its commission.</p>
        <div className="g2">
          <Dropdown label="Bot & where" value={bot} options={bots.map((b) => ({ value: b.id, label: whereN(b.name) }))} onChange={setBot} />
          <DatePicker label="Date" value={date} max={today} clearable={false} onChange={(d) => setDate(d || today)} />
        </div>
        <div className="g2">
          <Dropdown label="Platform" value={platform} options={PLATFORM_OPTIONS} onChange={setPlatform} />
          <label>Gold in the deal, g<input inputMode="decimal" autoComplete="off" placeholder="100" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        </div>
        <label>Final amount after commission, €<input inputMode="decimal" autoComplete="off" placeholder="11.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit" disabled={busy} aria-busy={busy}>{deal ? 'Save deal' : 'Add deal'}</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
