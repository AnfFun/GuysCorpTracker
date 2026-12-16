import { useData } from '../data/DataProvider';
import { addDays, kyivToday } from '../lib/dates';
import { dm, shortN } from '../lib/format';
import { earn } from '../lib/money';
import type { Range } from '../lib/period';

const MAX_DAYS = 62;

/** Gold farmed per day, stacked by bot: the days of the picked period (at most 62, up to today), or the last 14 days. */
export function FarmChart({ range }: { range?: Range }) {
  const { data } = useData();
  const today = kyivToday();
  const to = range?.to && range.to < today ? range.to : today;
  let from = range?.from ?? addDays(to, -13);
  if (from < addDays(to, -(MAX_DAYS - 1))) from = addDays(to, -(MAX_DAYS - 1));
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const bots = data.bots.filter((b) => !b.archived_at || data.farm.some((e) => e.bot_id === b.id && e.date >= from && e.date <= to));
  const cols = days.map((d) => ({
    d,
    parts: bots.map((b) => {
      const r = data.farm.find((e) => e.bot_id === b.id && e.date === d);
      return { c: b.color, v: r ? earn(r) : 0, n: shortN(b.name), id: b.id };
    }),
  }));
  const mx = Math.max(1, ...cols.map((x) => x.parts.reduce((s, p) => s + p.v, 0)));

  return (
    <div className="pn">
      <div className="ph">
        <h2>Farmed per day, g</h2>
        <div className="legend">{bots.map((b) => <span key={b.id}><i style={{ ['--c' as string]: b.color }} />{shortN(b.name)}</span>)}</div>
      </div>
      <p className="hint" style={{ margin: '-6px 0 12px' }}>Approximate gold earned: gold per hour × hours.</p>
      <div className="chart" role="img" aria-label={`Gold farmed per day, ${dm(from)} to ${dm(to)}`}>
        {cols.map((x) => {
          const t = x.parts.reduce((s, p) => s + p.v, 0);
          return (
            <div className={'col' + (x.d === today ? ' td' : '')} key={x.d} title={`${dm(x.d)}: ${x.parts.map((p) => `${p.n} ${Math.round(p.v)}g`).join(', ')}`}>
              <b>{t ? Math.round(t) : ''}</b>
              <div className="stk" style={{ height: `${(t / mx) * 76}%` }}>
                {x.parts.filter((p) => p.v).map((p) => <span key={p.id} style={{ flex: p.v, background: p.c }} />)}
              </div>
              <em>{x.d.slice(8)}</em>
            </div>
          );
        })}
      </div>
    </div>
  );
}
