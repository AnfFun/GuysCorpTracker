import { useData } from '../data/DataProvider';
import { eur, int, one } from '../lib/format';
import { dealsByMonth, farmByMonth, monthLabel } from '../lib/period';
import { ShowMore, useShowMore } from '../ui/ShowMore';

/** One row per month: gold farmed, hours, gold per hour, and its value at that month's deal price. Tap a month to look at it. */
export function FarmByMonth({ onPick }: { onPick: (month: string) => void }) {
  const { data } = useData();
  const rows = farmByMonth(data.farm);
  const prices = new Map(dealsByMonth(data.deals, []).map((d) => [d.month, d.perGold]));
  const page = useShowMore(rows);

  return (
    <div className="pn">
      <div className="ph"><h2>By month</h2><span className="mut">tap a month to look at it</span></div>
      <div className="scroll">
        <table className="bymonth">
          <thead><tr><th>Month</th><th className="n">Farmed</th><th className="n">Hours</th><th className="n">Per hour</th><th className="n">≈ Value</th></tr></thead>
          <tbody>
            {rows.length ? page.visible.map((r) => {
              const price = prices.get(r.month) ?? 0;
              return (
                <tr key={r.month} onClick={() => onPick(r.month)}>
                  <td>{monthLabel(r.month)}</td>
                  <td className="n"><b>{int(r.gold)}g</b></td>
                  <td className="n">{one(r.hours)} h</td>
                  <td className="n">{one(r.gph)} g/h</td>
                  <td className="n">{price ? eur(r.gold * price) : '—'}</td>
                </tr>
              );
            }) : <tr><td colSpan={5} className="mut">No entries yet</td></tr>}
          </tbody>
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
