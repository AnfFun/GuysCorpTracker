import { useEffect, useState, type FormEvent } from 'react';
import { deleteRow, saveDeal } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivDateOf, kyivMoment, kyivToday } from '../lib/dates';
import { eur, parseNum, whereN } from '../lib/format';
import { roundEur } from '../lib/money';
import { PLATFORM_OPTIONS } from '../lib/platforms';
import type { Deal, Platform } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { useToast } from '../shell/Toast';
import { DatePicker } from '../ui/DatePicker';
import { Dropdown } from '../ui/Dropdown';

export function DealDialog({ open, deal, onClose, onSaved }: { open: boolean; deal: Deal | null; onClose: () => void; onSaved?: () => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const bots = data.bots.filter((b) => !b.archived_at || b.id === deal?.bot_id);
  const [bot, setBot] = useState('');
  const [platform, setPlatform] = useState<Platform>('g2g');
  const [date, setDate] = useState(today);
  const [qty, setQty] = useState('');
  const [amt, setAmt] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setBot(deal?.bot_id ?? bots[0]?.id ?? '');
    setPlatform(deal?.platform ?? 'g2g');
    setDate(deal ? kyivDateOf(deal.occurred_at) : today);
    setQty(deal ? String(deal.gold_qty) : '');
    setAmt(deal ? String(deal.amount_eur) : '');
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = parseNum(qty), n = parseNum(amt);
    if (!(q > 0)) return setErr('Enter how much gold the deal was for.');
    if (!(n > 0)) return setErr('Enter the final amount after commission.');
    if (!bot) return setErr('Add a bot first.');
    const occurred_at = deal && kyivDateOf(deal.occurred_at) === date ? deal.occurred_at : kyivMoment(date);
    const row = { bot_id: bot, occurred_at, gold_qty: q, amount_eur: roundEur(n), platform };
    try {
      const saved = await saveDeal(deal ? { id: deal.id, ...row } : row);
      await reload();
      onClose();
      onSaved?.();
      if (deal) toast.show(`Deal of ${eur(row.amount_eur)} updated`);
      else toast.show(`Deal of ${eur(row.amount_eur)} added`, async () => {
        await deleteRow('deals', saved.id);
        await reload();
      });
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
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
          <button className="btn pri" type="submit">{deal ? 'Save deal' : 'Add deal'}</button>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Dialog>
  );
}
