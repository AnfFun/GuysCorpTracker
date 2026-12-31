import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { eur, int } from '../lib/format';
import { dealStats, periodLabel, periodRange, type Period } from '../lib/period';
import { PeriodPicker } from '../ui/PeriodPicker';
import { Roll } from '../ui/Roll';

/** The period to look at, and what was earned and sold in it, and earned per day. */
export function DealsPeriod({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  const { data } = useData();
  const today = kyivToday();
  const s = dealStats(data.deals, periodRange(period, today), today);
  return (
    <div className="pn">
      <div className="ph"><h2>{periodLabel(period)}</h2><PeriodPicker value={period} onChange={onChange} /></div>
      <dl className="trio pstats four" data-testid="period-sum">
        <div><dt>Earned</dt><dd><Roll value={s.earned} show={eur} /></dd></div>
        <div><dt>Sold</dt><dd><Roll value={s.gold} show={(n) => `${int(n)}g`} /></dd></div>
        <div><dt>Deals</dt><dd><Roll value={s.deals} show={int} /></dd></div>
        <div><dt>Avg per day</dt><dd title={`${eur(s.earned)} over ${s.days} ${s.days === 1 ? 'day' : 'days'}`}><Roll value={s.perDay} show={eur} /></dd></div>
      </dl>
    </div>
  );
}
