import { useData } from '../data/DataProvider';
import { dmy, eur } from '../lib/format';
import { payoutBreakdown } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Expense, Payout } from '../lib/types';
import { Dialog } from '../shell/Dialog';
import { KIND } from './ExpenseDialog';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const label = (x: Expense) => x.note || KIND[x.kind];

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
              const total = split.total[p.id] ?? 0;
              // One step a line: the share before investments, what the partner chipped in to whom and for what, what came back.
              const steps: [string, string][] = [
                ['Share of profit', eur(split.start[p.id] ?? 0)],
                ...split.cuts.filter((c) => (c.by[p.id] ?? 0) > 0)
                  .map((c): [string, string] => [c.x.paid_by ? `${nameOf(data.profiles, c.x.paid_by)}: ${label(c.x)}` : label(c.x), `−${eur(c.by[p.id])}`]),
                ...returned.filter((x) => x.paid_by === p.id).map((x): [string, string] => [`Investment back: ${label(x)}`, eur(x.amount_eur, true)]),
              ];
              return (
                <li key={p.id}>
                  <span className="payee"><b>{p.display_name}</b> <span className="mut">{pctFmt.format(period?.parts[p.id] ?? 0)}%</span></span>
                  <b className="amt">{eur(total)}</b>
                  <dl className="steps">
                    {steps.map(([what, amt], i) => <div key={i}><dt>{what}</dt><dd>{amt}</dd></div>)}
                  </dl>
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
