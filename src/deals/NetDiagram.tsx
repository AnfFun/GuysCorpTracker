import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { eur, shortN } from '../lib/format';
import { balanceShares, currentPeriod, doneDeals, invested, onPlatforms, sumEur } from '../lib/money';
import { ordered } from '../lib/people';
import { PLATFORMS } from '../lib/platforms';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bots on the left feed one interchange, the money on all the platforms, which branches to the three partners. Port of the prototype's drawNet. */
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
  const t = onPlatforms(data.deals, data.payouts);
  const share = balanceShares(t.balance, data.expenses, cur);
  const inv = invested(data.expenses);
  const extra = Object.values(inv).some((v) => v > 0);
  const done = doneDeals(data.deals);

  const ready = W >= 10;
  // Phones (narrow): top to bottom — bots in a row, the total under them, the partners in a row at the bottom.
  // Wider screens: left to right, as in the prototype.
  const tall = W < 560;
  const partner = (p: (typeof people)[number]) => {
    // Below zero (less on the platforms than the subscriptions waiting) shows as 0.
    const amt = Math.max(0, share[p.id] ?? 0), put = inv[p.id] ?? 0;
    return { amt, put, own: p.id === me?.id, on: hot === p.id, pct: pctFmt.format(cur?.parts[p.id] ?? 0), label: `${p.display_name}: share of profit ${eur(amt)}${put > 0 ? `, plus ${eur(put)} invested` : ''}` };
  };
  const hoverable = (id: string) => ({
    onPointerEnter: () => setHot(id), onPointerLeave: () => setHot(null), onFocus: () => setHot(id), onBlur: () => setHot(null),
  });
  const dot = (own: boolean) => ({ r: own ? 10 : 8, fill: own ? 'var(--ink)' : 'var(--bg)', stroke: own ? 'var(--bg)' : 'var(--ink2)', strokeWidth: own ? 3 : 4 });
  const botSum = (id: string) => sumEur(done.filter((d) => d.bot_id === id), (d) => d.amount_eur);

  let H: number, body: ReactNode;
  if (tall) {
    const xg = Math.round(W / 2), yb = 58, yg = 206, ym = yg - 44, yd = yg + 34, yp = yg + 150;
    H = yp + (extra ? 96 : 78);
    const colB = W / Math.max(1, bots.length), colP = W / Math.max(1, people.length);
    body = (
      <>
        {bots.map((b, i) => {
          const x = Math.round((i + 0.5) * colB), v = Math.max(yb, ym - Math.abs(x - xg));
          return (
            <g key={b.id}>
              <path className="bl" pathLength={1} stroke={b.color} d={`M${x} ${yb}V${v}L${xg} ${ym}V${yg}`} />
              <circle className="bdot" cx={x} cy={yb} r="7" fill="var(--ink)" stroke="var(--bg)" strokeWidth="3" />
              {/* Name and amount above the dot, so the line running down from it crosses no text. */}
              <text className="nm" x={x} y={yb - 34} textAnchor="middle">{shortN(b.name).split(' ').pop()}</text>
              <text className="mt" x={x} y={yb - 16} textAnchor="middle">{eur(botSum(b.id))}</text>
            </g>
          );
        })}
        {people.map((p, j) => {
          const x = Math.round((j + 0.5) * colP), dx = Math.abs(x - xg), run = Math.min(dx, yp - 14 - yd), q = partner(p);
          const d = dx ? `M${xg} ${yg}V${yd}L${x} ${yd + run}L${x} ${yp}` : `M${xg} ${yg}L${x} ${yp}`;
          return (
            <g key={p.id} className={'tg' + (q.on ? ' hot' : '')} data-p={p.id} tabIndex={0} role="button" aria-label={q.label} {...hoverable(p.id)}>
              <path pathLength={1} className={'br' + (q.own ? ' own' : '') + (q.on ? ' hot' : '')} d={d} />
              <circle className="tdot" cx={x} cy={yp} {...dot(q.own)} />
              <text className="nm" x={x} y={yp + 30} textAnchor="middle">{p.display_name}<tspan className="mt" dx="5">{q.pct}%</tspan></text>
              <text className="am" x={x} y={yp + 49} textAnchor="middle">{eur(q.amt)}</text>
              <text className="mt" x={x} y={yp + 66} textAnchor="middle">share of profit</text>
              {q.put > 0 && <text className="mt" x={x} y={yp + 83} textAnchor="middle">{`+ ${eur(q.put)} invested`}</text>}
              <rect x={Math.round(x - colP / 2)} y={yp - 14} width={Math.round(colP)} height={q.put > 0 ? 104 : 88} fill="transparent" />
            </g>
          );
        })}
        <circle className="hub" cx={xg} cy={yg} r="15" fill="var(--bg)" stroke="var(--ink)" strokeWidth="5" />
        <text className="nm hubt" x={xg + 28} y={yg - 20}>Total</text>
        <text className="nm hubt" x={xg + 28} y={yg - 2}>{eur(t.balance)}</text>
        {PLATFORMS.map((p, i) => <text key={p.id} className="mt hubt" x={xg + 28} y={yg + 16 + i * 17}>{`${p.name} ${eur(t.by[p.id])}`}</text>)}
      </>
    );
  } else {
    const nB = Math.max(1, bots.length);
    const lw = 156, xt = W - lw - 16, xg = Math.round(W * 0.42), xb = 20, xm = xg - 30;
    H = Math.round(Math.min(480, Math.max(380, W * 0.66)));
    let gB = Math.min(92, (H - 110) / Math.max(1, nB - 1));
    if (nB > 1) gB = Math.min(gB, (xm - xb - 40) / ((nB - 1) / 2));
    const gT = Math.max(42, Math.min(128, (H - 100) / 2, xt - xg - 48));
    const yc = Math.round(H / 2);
    body = (
      <>
        {bots.map((b, i) => {
          const y = Math.round(yc + (i - (bots.length - 1) / 2) * gB), dy = Math.abs(y - yc);
          return (
            <g key={b.id}>
              <path className="bl" pathLength={1} stroke={b.color} d={`M${xb + 8} ${y}H${xm - dy}L${xm} ${yc}`} />
              <circle className="bdot" cx={xb + 8} cy={y} r="7" fill="var(--ink)" stroke="var(--bg)" strokeWidth="3" />
              <text className="nm" x={xb} y={y - 16}>{shortN(b.name)}</text>
              <text className="mt" x={xb} y={y + 26}>{eur(botSum(b.id))} received</text>
            </g>
          );
        })}
        <path className="bl" pathLength={1} stroke="var(--redl)" d={`M${xm} ${yc}H${xg}`} />
        {people.map((p, j) => {
          const y = Math.round(yc + (j - 1) * gT), dy = Math.abs(y - yc), x1 = xg + 28, run = Math.min(dy, xt - x1 - 12), q = partner(p);
          const d = dy ? `M${xg} ${yc}H${x1}L${x1 + run} ${y}H${xt}` : `M${xg} ${yc}H${xt}`;
          return (
            <g key={p.id} className={'tg' + (q.on ? ' hot' : '')} data-p={p.id} tabIndex={0} role="button" aria-label={q.label} {...hoverable(p.id)}>
              <path pathLength={1} className={'br' + (q.own ? ' own' : '') + (q.on ? ' hot' : '')} d={d} />
              <circle className="tdot" cx={xt} cy={y} {...dot(q.own)} />
              <text className="nm" x={xt + 18} y={y - 3}>{p.display_name}<tspan className="mt" dx="6">{q.pct}%</tspan></text>
              <text className="am" x={xt + 18} y={y + 16}>{eur(q.amt)}</text>
              <text className="mt" x={xt + 18} y={y + 33}>share of profit</text>
              {q.put > 0 && <text className="mt" x={xt + 18} y={y + 50}>{`+ ${eur(q.put)} invested`}</text>}
              <rect x={xt - 14} y={y - 24} width={lw + 24} height={q.put > 0 ? 80 : 48} fill="transparent" />
            </g>
          );
        })}
        <circle className="hub" cx={xg} cy={yc} r="15" fill="var(--bg)" stroke="var(--ink)" strokeWidth="5" />
        <text className="nm hubt" x={xg} y={yc - 28} textAnchor="middle">Total</text>
        <text className="nm hubt" x={xg} y={yc + 40} textAnchor="middle">{eur(t.balance)}</text>
        {PLATFORMS.map((p, i) => <text key={p.id} className="mt hubt" x={xg} y={yc + 58 + i * 17} textAnchor="middle">{`${p.name} ${eur(t.by[p.id])}`}</text>)}
      </>
    );
  }

  return (
    <svg
      ref={svg} className={'net' + (hot ? ' trace' : '')} role="img" aria-label="How the income is split between the partners"
      viewBox={ready ? `0 0 ${W} ${H}` : undefined} height={ready ? H : undefined}
    >
      {ready && body}
    </svg>
  );
}
