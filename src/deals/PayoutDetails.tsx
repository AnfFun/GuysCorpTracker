import { useData } from '../data/DataProvider';
import { dmy, eur } from '../lib/format';
import { payoutBreakdown } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { KIND } from './ExpenseDialog';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

/** How one payout is shared out: each partner's share of profit and returned investments, apart and in total. */
export function PayoutDetails({ payout, onClose }: { payout: Payout | null; onClose: () => void }) {
  const { data } = useData();
  const people = ordered(data.profiles);
  const split = payout ? payoutBreakdown(payout, data.expenses, data.periods) : null;
  const net = split, returned = split?.returned ?? [], period = split?.period;

  return (
    <Dialog open={payout != null} onClose={onClose}>
      {payout && split && (
        <div className="dlg">
          <h2>Payout · {dmy(payout.date)}</h2>
          <p className="hint">
            {`${eur(payout.amount_eur)} withdrawn`}
            {net && net.fee > 0 ? ` · fee ${eur(net.fee)} (${net.rule}) · ${eur(net.received)} received` : ''}
            {payout.note ? ` · ${payout.note}` : ''}
          </p>
          <ul className="payto" aria-label="Who gets what">
            {people.map((p) => {
              const share = split.parts[p.id] ?? 0, back = split.back[p.id] ?? 0, total = split.total[p.id] ?? 0;
              return (
                <li key={p.id}>
                  <span className="payee"><b>{p.display_name}</b> <span className="mut">{pctFmt.format(period?.parts[p.id] ?? 0)}%</span></span>
                  <b className="amt">{eur(total)}</b>
                  <small>{`share of profit ${eur(share)}${back ? ` · investments ${eur(back)}` : ''}`}</small>
                </li>
              );
            })}
          </ul>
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
