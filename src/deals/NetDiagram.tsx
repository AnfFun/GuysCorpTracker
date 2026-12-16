import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { eur, shortN } from '../lib/format';
import { currentPeriod, doneDeals, g2g, invested, sharesOf } from '../lib/money';
import { ordered } from '../lib/people';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bots on the left feed the G2G interchange, which branches to the three partners. Port of the prototype's drawNet. */
export function NetDiagram({ pulse }: { pulse: number }) {
  const { data } = useData();
  const { me } = useAuth();
  const svg = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(0);
  const [hot, setHot] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A train runs along each partner branch when a deal is added.
  useEffect(() => {
    const el = svg.current;
    if (!pulse || !el || reduced()) return;
    el.querySelectorAll<SVGPathElement>('.br').forEach((p, i) => {
      const L = p.getTotalLength();
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('r', '6');
      c.setAttribute('fill', 'var(--ink)');
      c.setAttribute('stroke', 'var(--redl)');
      c.setAttribute('stroke-width', '3');
      el.appendChild(c);
      const t0 = performance.now() + i * 140, dur = 1100;
      const step = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - (1 - k) ** 3, pt = p.getPointAtLength(e * L);
        c.setAttribute('cx', String(pt.x));
        c.setAttribute('cy', String(pt.y));
        if (k < 1) requestAnimationFrame(step);
        else setTimeout(() => c.remove(), 180);
      };
      requestAnimationFrame(step);
    });
  }, [pulse]);

  const bots = data.bots.filter((b) => !b.archived_at || data.deals.some((d) => d.bot_id === b.id));
  const people = ordered(data.profiles);
  const cur = currentPeriod(data.periods, kyivToday());
  const t = g2g(data.deals, data.payouts);
  const share = sharesOf(t.balance, cur);
  const inv = invested(data.expenses);
  const extra = Object.values(inv).some((v) => v > 0);
  const done = doneDeals(data.deals);

  const nar = W < 560, nB = Math.max(1, bots.length);
  const lw = nar ? 96 : 156, xt = W - lw - 16, xg = Math.round(nar ? W * 0.4 : W * 0.42), xb = nar ? 10 : 20, xm = xg - 30;
  let H = nar ? 0 : Math.round(Math.min(480, Math.max(380, W * 0.66)));
  let gB = nar ? 84 : Math.min(92, (H - 110) / Math.max(1, nB - 1));
  if (nB > 1) gB = Math.min(gB, (xm - xb - 40) / ((nB - 1) / 2));
  const gT = nar ? Math.max(extra ? 80 : 60, Math.min(66, xt - xg - 48)) : Math.max(42, Math.min(128, (H - 100) / 2, xt - xg - 48));
  if (nar) H = Math.round(Math.max(2 * gT + (extra ? 120 : 92), (nB - 1) * gB + 112));
  const yc = Math.round(H / 2);
  const ready = W >= 10;

  return (
    <svg
      ref={svg} className={'net' + (hot ? ' trace' : '')} role="img" aria-label="How G2G income is split between the partners"
      viewBox={ready ? `0 0 ${W} ${H}` : undefined} height={ready ? H : undefined}
    >
      {ready && (
        <>
          {bots.map((b, i) => {
            const y = Math.round(yc + (i - (bots.length - 1) / 2) * gB), dy = Math.abs(y - yc);
            const sum = done.filter((d) => d.bot_id === b.id).reduce((s, d) => s + d.amount_eur, 0);
            return (
              <g key={b.id}>
                <path className="bl" stroke={b.color} d={`M${xb + 8} ${y}H${xm - dy}L${xm} ${yc}`} />
                <circle cx={xb + 8} cy={y} r="7" fill="var(--ink)" stroke="var(--bg)" strokeWidth="3" />
                <text className="nm" x={xb} y={y - 16}>{nar ? shortN(b.name).split(' ').pop() : shortN(b.name)}</text>
                <text className="mt" x={xb} y={y + 26}>{eur(sum)}{nar ? '' : ' received'}</text>
              </g>
            );
          })}
          <path className="bl" stroke="var(--redl)" d={`M${xm} ${yc}H${xg}`} />
          {people.map((p, j) => {
            const y = Math.round(yc + (j - 1) * gT), dy = Math.abs(y - yc), x1 = xg + 28, own = p.id === me?.id;
            // On a phone the branches are spread further apart than there is room to run diagonally, so the diagonal gets steeper.
            const run = Math.min(dy, xt - x1 - 12);
            const d = dy ? `M${xg} ${yc}H${x1}L${x1 + run} ${y}H${xt}` : `M${xg} ${yc}H${xt}`;
            const amt = share[p.id] ?? 0, put = inv[p.id] ?? 0, on = hot === p.id;
            return (
              <g
                key={p.id} className={'tg' + (on ? ' hot' : '')} data-p={p.id} tabIndex={0} role="button"
                aria-label={`${p.display_name}: share of profit ${eur(amt)}${put > 0 ? `, plus ${eur(put)} invested` : ''}`}
                onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)}
                onFocus={() => setHot(p.id)} onBlur={() => setHot(null)}
              >
                <path className={'br' + (own ? ' own' : '') + (on ? ' hot' : '')} d={d} />
                <circle className="tdot" cx={xt} cy={y} r={own ? 10 : 8} fill={own ? 'var(--ink)' : 'var(--bg)'} stroke={own ? 'var(--bg)' : 'var(--ink2)'} strokeWidth={own ? 3 : 4} />
                <text className="nm" x={xt + 18} y={y - 3}>{p.display_name}<tspan className="mt" dx="6">{pctFmt.format(cur?.parts[p.id] ?? 0)}%</tspan></text>
                <text className="am" x={xt + 18} y={y + 16}>{eur(amt)}</text>
                <text className="mt" x={xt + 18} y={y + 33}>share of profit</text>
                {put > 0 && <text className="mt" x={xt + 18} y={y + 50}>{`+ ${eur(put)} invested`}</text>}
                <rect x={xt - 14} y={y - 24} width={lw + 24} height={put > 0 ? 80 : 48} fill="transparent" />
              </g>
            );
          })}
          <circle cx={xg} cy={yc} r="15" fill="var(--bg)" stroke="var(--ink)" strokeWidth="5" />
          <text className="nm" x={xg} y={yc - 28} textAnchor="middle">G2G</text>
          <text className="nm" x={xg} y={yc + 40} textAnchor="middle">{eur(t.balance)}</text>
          <text className="mt" x={xg} y={yc + 58} textAnchor="middle">on G2G now</text>
        </>
      )}
    </svg>
  );
}
