import { useState } from 'react';
import { useData } from '../data/DataProvider';
import { eur } from '../lib/format';
import { currentPeriod, onPlatforms, sumEur } from '../lib/money';
import { kyivToday } from '../lib/dates';
import { periodRange, type Period } from '../lib/period';
import { ordered } from '../lib/people';
import type { Deal } from '../lib/types';
import { Icon } from '../ui/Icon';
import { DealDialog } from './DealDialog';
import { DealsByMonth } from './DealsByMonth';
import { DealsPeriod } from './DealsPeriod';
import { DealsTable } from './DealsTable';
import { NetDiagram } from './NetDiagram';
import { Operations } from './Operations';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

export function DealsPage() {
  const { data } = useData();
  const [dlg, setDlg] = useState<{ open: boolean; deal: Deal | null }>({ open: false, deal: null });
  const [pulse, setPulse] = useState(0);
  const [period, setPeriod] = useState<Period>({ kind: 'all' });
  const range = periodRange(period, kyivToday());
  const pickMonth = (month: string) => {
    setPeriod({ kind: 'month', month });
    document.querySelector('.period')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };
  const t = onPlatforms(data.deals, data.payouts);
  const inProgress = data.deals.filter((d) => d.status === 'in_progress');
  const cur = currentPeriod(data.periods, kyivToday());
  const split = cur ? ordered(data.profiles).map((p) => pctFmt.format(cur.parts[p.id] ?? 0)).join('/') : '';
  const edit = (deal: Deal) => setDlg({ open: true, deal });

  return (
    <section>
      <div className="vh">
        <div>
          <h1>Deals</h1>
          <p className="sub">Each deal: which bot and where, the platform it was sold on, how much gold, and the final amount after commission. Deals are entered by hand for now.</p>
        </div>
        <div className="acts">
          <button className="btn pri" type="button" onClick={() => setDlg({ open: true, deal: null })} disabled={!data.bots.some((b) => !b.archived_at)}>
            <Icon name="plus" />Add deal
          </button>
        </div>
      </div>

      <DealsPeriod period={period} onChange={setPeriod} />

      <div className="pn">
        <div className="ph"><h2>Income split</h2></div>
        <NetDiagram pulse={pulse} />
        <p className="netcap">
          Total is the money on all platforms now: {eur(t.balance)} (income {eur(t.income)} − payouts {eur(t.paidOut)}). Subscriptions and services come off the top and go back to whoever paid; the rest is split {split} by current shares.
          {inProgress.length ? ` +${eur(sumEur(inProgress, (d) => d.amount_eur))} is still in progress and not counted yet.` : ''}
          {' '}“+ invested” is Other spending, returned when Vlad picks it in a payout.
        </p>
      </div>

      <Operations onEditDeal={edit} range={range} />
      <DealsTable onEdit={edit} />
      <DealsByMonth onPick={pickMonth} />
      <DealDialog open={dlg.open} deal={dlg.deal} onClose={() => setDlg({ open: false, deal: null })} onSaved={() => setPulse((n) => n + 1)} />
    </section>
  );
}
