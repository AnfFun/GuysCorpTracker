import { useData } from '../data/DataProvider';
import { int, one } from '../lib/format';
import { farmByMonth, monthLabel } from '../lib/period';
import { ShowMore, useShowMore } from '../ui/ShowMore';

/** One row per month: gold farmed, hours and gold per hour. Tap a month to look at it. */
export function FarmByMonth({ onPick }: { onPick: (month: string) => void }) {
  const { data } = useData();
  const rows = farmByMonth(data.farm);
  const page = useShowMore(rows);

  return (
    <div className="pn">
      <div className="ph"><h2>By month</h2><span className="mut">tap a month to look at it</span></div>
      <div className="scroll">
        <table className="bymonth">
          <thead><tr><th>Month</th><th className="n">Farmed</th><th className="n">Hours</th><th className="n">Per hour</th></tr></thead>
          <tbody>
            {rows.length ? page.visible.map((r) => {
              return (
                <tr key={r.month} onClick={() => onPick(r.month)}>
                  <td>{monthLabel(r.month)}</td>
                  <td className="n"><b>{int(r.gold)}g</b></td>
                  <td className="n">{one(r.hours)} h</td>
                  <td className="n">{one(r.gph)} g/h</td>
                </tr>
              );
            }) : <tr><td colSpan={4} className="mut">No entries yet</td></tr>}
          </tbody>
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
