import { useData } from '../data/DataProvider';
import { eur, int, pricePerGold } from '../lib/format';
import { dealsByMonth, monthLabel } from '../lib/period';
import { ShowMore, useShowMore } from '../ui/ShowMore';

/** One row per month: deals, gold sold, euros earned, price per 1g and payouts. Tap a month to look at it. */
export function DealsByMonth({ onPick }: { onPick: (month: string) => void }) {
  const { data } = useData();
  const rows = dealsByMonth(data.deals, data.payouts);
  const page = useShowMore(rows);

  return (
    <div className="pn">
      <div className="ph"><h2>By month</h2><span className="mut">tap a month to look at it</span></div>
      <div className="scroll">
        <table className="bymonth">
          <thead><tr><th>Month</th><th className="n">Deals</th><th className="n">Sold</th><th className="n">Earned</th><th className="n">Per 1g</th><th className="n">Paid out</th></tr></thead>
          <tbody>
            {rows.length ? page.visible.map((r) => (
              <tr key={r.month} onClick={() => onPick(r.month)}>
                <td>{monthLabel(r.month)}</td>
                <td className="n">{r.deals}</td>
                <td className="n">{r.gold ? `${int(r.gold)}g` : '—'}</td>
                <td className="n"><b>{eur(r.earned)}</b></td>
                <td className="n">{r.gold ? pricePerGold(r.perGold) : '—'}</td>
                <td className="n">{r.paidOut ? eur(r.paidOut) : '—'}</td>
              </tr>
            )) : <tr><td colSpan={6} className="mut">No deals yet</td></tr>}
          </tbody>
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
