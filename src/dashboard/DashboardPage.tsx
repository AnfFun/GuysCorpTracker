import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { KIND } from '../deals/ExpenseDialog';
import { PayoutDetails } from '../deals/PayoutDetails';
import { kyivDateOf, kyivToday } from '../lib/dates';
import { dm, eur, eurParts, int, shortN } from '../lib/format';
import { currentPeriod, doneDeals, g2g, g2gShares, g2gSplit, invested, isShared, leftEur, payoutBreakdown, periodAt, sharesOf, toCents } from '../lib/money';
import { nameOf } from '../lib/people';
import type { Deal, Payout } from '../lib/types';
import { Icon } from '../ui/Icon';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const LATEST = 5;

/** A big euro amount with the currency sign and the cents set smaller. */
function Money({ value }: { value: number }) {
  const parts = eurParts(value);
  const cur = parts.filter((p) => p.type === 'currency').map((p) => p.value).join('');
  const dec = parts.filter((p) => p.type === 'decimal' || p.type === 'fraction').map((p) => p.value).join('');
  const main = parts.filter((p) => !['currency', 'decimal', 'fraction', 'literal'].includes(p.type)).map((p) => p.value).join('');
  return <><span className="cur">{cur}</span>{main}<span className="dec">{dec}</span></>;
}

/** How your share adds up, one station a step: what G2G holds, less the subscriptions and services to return, your
 *  percentage of the rest, and what you paid for those yourself, back. The red dot is where your money ends up. */
function ShareRoute({ balance, rest, pct, part, back, total }: { balance: number; rest: number; pct: string; part: number; back: number; total: number }) {
  const shared = (toCents(balance) - toCents(rest)) / 100;
  if (balance < 0) return <p className="hint">{`Payouts add up to ${eur(-balance)} more than the income on G2G.`}</p>;
  if (rest < 0) return <p className="hint">{`G2G holds ${eur(balance)}, less than the ${eur(shared)} of subscriptions and services to return first.`}</p>;
  return (
    <ol className="route" aria-label="How your share adds up">
      <li className="x"><span>On G2G now</span><b>{eur(balance)}</b></li>
      {shared > 0 && <li><span>Subscriptions and services</span><b>{`−${eur(shared)}`}</b></li>}
      <li className={back > 0 ? undefined : 'you'}><span>{`Your ${pct}%${shared > 0 ? ` of ${eur(rest)}` : ''}`}</span><b>{eur(part)}</b></li>
      {back > 0 && <li><span>Paid by you, comes back</span><b>{eur(back, true)}</b></li>}
      {back > 0 && <li className="you"><span>Your share</span><b>{eur(total)}</b></li>}
    </ol>
  );
}

/** The summary page: your share of the money on G2G now, the latest payouts and deals, and what needs attention. */
export function DashboardPage() {
  const { data } = useData();
  const { me } = useAuth();
  const [shown, setShown] = useState<Payout | null>(null);
  const today = kyivToday();
  const by = (id: string | null) => nameOf(data.profiles, id);

  const t = g2g(data.deals, data.payouts);
  // Your share of a deal: its amount split by the shares in force on the deal's Kyiv day.
  // Split with the same exact split as everything else, so the three partners' shares add up to the deal to the cent.
  const mine = (d: Deal) => (me && data.periods.length ? sharesOf(d.amount_eur, periodAt(data.periods, kyivDateOf(d.occurred_at)))[me.id] ?? 0 : 0);
  const cur = currentPeriod(data.periods, today);
  const myPct = me ? cur?.parts[me.id] ?? 0 : 0;
  // Subscriptions and services waiting already count; below zero (less on G2G than they add up to) shows as 0.
  const myShare = me ? Math.max(0, g2gShares(t.balance, data.expenses, cur)[me.id] ?? 0) : 0;
  const split = g2gSplit(t.balance, data.expenses, cur);
  const pending = invested(data.expenses);
  const myInvested = me ? pending[me.id] ?? 0 : 0;

  const payouts = [...data.payouts]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, LATEST);
  const deals = [...doneDeals(data.deals)].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).slice(0, LATEST);
  const idle = data.bots.filter((b) => !b.archived_at && !data.farm.some((e) => e.bot_id === b.id && e.date === today));
  const waiting = data.expenses
    .filter((x) => !isShared(x.kind) && leftEur(x) > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return (
    <section>
      <div className="hero">
        <div className="mine">
          <h1>Dashboard</h1>
          <p className="wl">Your share on G2G now</p>
          <div className="bal" data-testid="my-share" aria-live="polite"><Money value={myShare} /></div>
          {me && <ShareRoute balance={t.balance} rest={split.rest} pct={pctFmt.format(myPct)} part={split.parts[me.id] ?? 0} back={split.back[me.id] ?? 0} total={myShare} />}
          {myInvested > 0 && (
            <div className="inv" data-testid="my-invested">
              <p>Invested<small>Your own money, not counted above</small></p>
              <b>{eur(myInvested)}</b>
            </div>
          )}
        </div>
        <div className="pn">
          <div className="ph"><h2>Latest deals</h2><Link className="lnk" to="/deals">All deals</Link></div>
          {deals.length ? (
            <ul className="dep">
              {deals.map((d) => {
                const bot = data.bots.find((b) => b.id === d.bot_id);
                return (
                  <li key={d.id}>
                    <span className="sd" style={{ background: bot?.color }} />
                    <span className="t">{dm(kyivDateOf(d.occurred_at))} · {bot ? shortN(bot.name) : 'Unknown bot'}<small>{d.gold_qty ? `${int(d.gold_qty)}g · ` : ''}entered by {by(d.created_by)}</small></span>
                    <b><span>{eur(d.amount_eur, true)}</span><small>your share {eur(mine(d))}</small></b>
                  </li>
                );
              })}
            </ul>
          ) : <p className="empty">No deals yet.</p>}
        </div>
      </div>

      <div className="row2">
        <div className="pn">
          <div className="ph"><h2>Latest payouts</h2><Link className="lnk" to="/deals">All operations</Link></div>
          {payouts.length ? (
            <ul className="dep">
              {payouts.map((p) => {
                const r = payoutBreakdown(p, data.expenses, data.periods);
                const share = me ? r.parts[me.id] ?? 0 : 0, back = me ? r.back[me.id] ?? 0 : 0, total = me ? r.total[me.id] ?? 0 : 0;
                return (
                  <li key={p.id}>
                    <span className="sd proc" />
                    <span className="t">
                      <button type="button" className="rowlink" onClick={() => setShown(p)}>{dm(p.date)} · {p.note || 'Payout'}</button>
                      <small>{`${by(p.created_by)} withdrew ${eur(p.amount_eur)}`}</small>
                      <small>{`you got ${eur(total)} (share of profit ${eur(share)}${back ? ` + investments ${eur(back)}` : ''})`}</small>
                    </span>
                    <b>{eur(total)}<small>to you</small></b>
                  </li>
                );
              })}
            </ul>
          ) : <p className="empty">No payouts yet.</p>}
        </div>

        <div className="pn">
          <div className="ph"><h2>Attention</h2></div>
          {idle.length || waiting.length ? (
            <ul className="al">
              {idle.map((b) => (
                <li key={b.id}><Icon name="warn" size={20} /><div><b>{`${shortN(b.name)}: not logged today`}</b><Link className="lnk" to="/farm">Log it</Link></div></li>
              ))}
              {waiting.map((x) => (
                <li key={x.id}><Icon name="warn" size={20} /><div><b>{`${by(x.paid_by)} · ${x.note || KIND[x.kind]} ${eur(leftEur(x))} waits to be returned`}</b></div></li>
              ))}
            </ul>
          ) : <p className="empty">All clear.</p>}
        </div>
      </div>

      <PayoutDetails payout={shown} onClose={() => setShown(null)} />
    </section>
  );
}
