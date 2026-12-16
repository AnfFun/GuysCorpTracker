import { useData } from '../data/DataProvider';
import { addDays, kyivToday } from '../lib/dates';
import { dm, shortN } from '../lib/format';
import { earn } from '../lib/money';

/** Gold farmed per day over the last 14 days, stacked by bot. */
export function FarmChart() {
  const { data } = useData();
  const today = kyivToday();
  const bots = data.bots.filter((b) => !b.archived_at || data.farm.some((e) => e.bot_id === b.id && e.date >= addDays(today, -13)));
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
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
      <div className="chart" role="img" aria-label="Gold farmed per day over two weeks">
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
