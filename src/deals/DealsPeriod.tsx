import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { eur, int } from '../lib/format';
import { dealStats, periodLabel, periodRange, type Period } from '../lib/period';
import { PeriodPicker } from '../ui/PeriodPicker';

/** The period to look at, and what was earned and sold in it, and earned per day. */
export function DealsPeriod({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  const { data } = useData();
  const today = kyivToday();
  const s = dealStats(data.deals, periodRange(period, today), today);
  return (
    <div className="pn">
      <div className="ph"><h2>{periodLabel(period)}</h2><PeriodPicker value={period} onChange={onChange} /></div>
      <dl className="trio pstats four" data-testid="period-sum">
        <div><dt>Earned</dt><dd>{eur(s.earned)}</dd></div>
        <div><dt>Sold</dt><dd>{int(s.gold)}g</dd></div>
        <div><dt>Deals</dt><dd>{s.deals}</dd></div>
        <div><dt>Avg per day</dt><dd title={`${eur(s.earned)} over ${s.days} ${s.days === 1 ? 'day' : 'days'}`}>{eur(s.perDay)}</dd></div>
      </dl>
    </div>
  );
}
