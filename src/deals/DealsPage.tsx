import { useState } from 'react';
import { useData } from '../data/DataProvider';
import { eur, plural } from '../lib/format';
import { currentPeriod, doneDeals, totals } from '../lib/money';
import { kyivToday } from '../lib/dates';
import { ordered } from '../lib/people';
import type { Deal } from '../lib/types';
import { Icon } from '../ui/Icon';
import { DealDialog } from './DealDialog';
import { DealsTable } from './DealsTable';
import { NetDiagram } from './NetDiagram';
import { Operations } from './Operations';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

export function DealsPage() {
  const { data } = useData();
  const [dlg, setDlg] = useState<{ open: boolean; deal: Deal | null }>({ open: false, deal: null });
  const [pulse, setPulse] = useState(0);
  const t = totals(data.deals, data.expenses);
  const inProgress = data.deals.filter((d) => d.status === 'in_progress');
  const cur = currentPeriod(data.periods, kyivToday());
  const split = cur ? ordered(data.profiles).map((p) => pctFmt.format(cur.parts[p.id] ?? 0)).join('/') : '';
  const edit = (deal: Deal) => setDlg({ open: true, deal });

  return (
    <>
      <div className="vh">
        <div>
          <h1>G2G deals</h1>
          <p className="sub">Each deal: which bot and where, how much gold, and the final amount after commission. Deals are entered by hand for now; the G2G API comes later.</p>
        </div>
        <div className="acts">
          <button className="btn pri" type="button" onClick={() => setDlg({ open: true, deal: null })} disabled={!data.bots.some((b) => !b.archived_at)}>
            <Icon name="plus" />Add deal
          </button>
        </div>
      </div>

      <div className="pn">
        <div className="ph"><h2>Income split</h2></div>
        <NetDiagram pulse={pulse} />
        <p className="netcap">
          Income: {eur(t.income)} from {doneDeals(data.deals).length} completed {plural(doneDeals(data.deals).length, ['deal', 'deals'])}{inProgress.length ? ` (+${eur(inProgress.reduce((s, d) => s + d.amount_eur, 0))} still in progress)` : ''}, already after commission.
          {' '}Expenses {eur(t.expenses)} come off the top, and the rest is split {split}{data.periods.length > 1 ? ' (earlier profit by the shares in force at the time)' : ''}.
        </p>
      </div>

      <Operations onEditDeal={edit} />
      <DealsTable onEdit={edit} />
      <DealDialog open={dlg.open} deal={dlg.deal} onClose={() => setDlg({ open: false, deal: null })} onSaved={() => setPulse((n) => n + 1)} />
    </>
  );
}
