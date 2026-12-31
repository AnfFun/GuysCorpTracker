import { useData } from '../data/DataProvider';
import { dmy, eur } from '../lib/format';
import { payoutBreakdown } from '../lib/money';
import { nameOf } from '../lib/people';
import { platformName } from '../lib/platforms';
import type { Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { KIND } from './ExpenseDialog';
import { PayoutSplit } from './PayoutSplit';

/** How one payout is shared out: each partner's share of profit and returned investments, apart and in total. */
export function PayoutDetails({ payout, onClose }: { payout: Payout | null; onClose: () => void }) {
  const { data } = useData();
  const split = payout ? payoutBreakdown(payout, data.expenses, data.periods) : null;
  const returned = split?.returned ?? [];

  return (
    <Dialog open={payout != null} onClose={onClose}>
      {payout && split && (
        <div className="dlg">
          <h2>Payout · {dmy(payout.date)}</h2>
          <p className="hint">
            {`${eur(payout.amount_eur)} withdrawn from ${platformName(payout.platform)}`}
            {payout.note ? ` · ${payout.note}` : ''}
          </p>
          <PayoutSplit split={split} profiles={data.profiles} />
          <p className="hint">
            {returned.length
              ? 'Investments returned: ' + returned.map((x) => `${nameOf(data.profiles, x.paid_by)} · ${x.note || KIND[x.kind]} ${eur(x.amount_eur)}`).join(', ')
              : 'No investments returned.'}
          </p>
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
