import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { int, one, shortN } from '../lib/format';
import { farmStats, periodLabel, periodRange, type Period } from '../lib/period';
import { PeriodPicker } from '../ui/PeriodPicker';

/** The period to look at on Gold farm: gold, hours and gold per hour in it, and the split by bot. */
export function FarmPeriod({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  const { data } = useData();
  const today = kyivToday();
  const range = periodRange(period, today);
  const s = farmStats(data.farm, range);
  const bots = data.bots.filter((b) => s.bots[b.id]);

  return (
    <div className="pn">
      <div className="ph"><h2>{periodLabel(period)}</h2><PeriodPicker value={period} onChange={onChange} week /></div>
      <dl className="trio pstats" data-testid="period-sum">
        <div><dt>Farmed</dt><dd>{int(s.gold)}g</dd></div>
        <div><dt>Hours</dt><dd>{one(s.hours)} h</dd></div>
        <div><dt>Per hour</dt><dd>{one(s.gph)} g/h</dd></div>
      </dl>
      {bots.length > 0 && (
        <p className="cpart">
          {bots.map((b) => <span key={b.id}>{`${shortN(b.name)} · ${int(s.bots[b.id].gold)}g · ${one(s.bots[b.id].hours)} h`}</span>)}
        </p>
      )}
    </div>
  );
}
