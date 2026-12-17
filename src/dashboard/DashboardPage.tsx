import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { KIND } from '../deals/ExpenseDialog';
import { NetDiagram } from '../deals/NetDiagram';
import { PayoutDetails } from '../deals/PayoutDetails';
import { kyivDateOf, kyivToday } from '../lib/dates';
import { dm, eur, eurParts, int, shortN } from '../lib/format';
import { currentPeriod, doneDeals, g2g, invested, payoutBreakdown, periodAt, sharesOf } from '../lib/money';
import { nameOf } from '../lib/people';
import { inRange, monthLabel, periodRange } from '../lib/period';
import type { Deal, Payout } from '../lib/types';
import { Hint } from '../ui/Hint';
import { Icon } from '../ui/Icon';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const LATEST = 5;

/** A big euro amount with the currency sign and the cents set smaller, as in the prototype's balance. */
function Money({ value }: { value: number }) {
  const parts = eurParts(value);
  const cur = parts.filter((p) => p.type === 'currency').map((p) => p.value).join('');
  const dec = parts.filter((p) => p.type === 'decimal' || p.type === 'fraction').map((p) => p.value).join('');
  const main = parts.filter((p) => !['currency', 'decimal', 'fraction', 'literal'].includes(p.type)).map((p) => p.value).join('');
  return <><span className="cur">{cur}</span>{main}<span className="dec">{dec}</span></>;
}

/** The summary page: your share of the money on G2G now, the latest payouts and deals, and what needs attention. */
export function DashboardPage() {
  const { data } = useData();
  const { me } = useAuth();
  const [shown, setShown] = useState<Payout | null>(null);
  const today = kyivToday();
  const by = (id: string | null) => nameOf(data.profiles, id);

  const t = g2g(data.deals, data.payouts);
  // Income and Paid out on the dashboard are this month's and only your part; G2G now is the whole balance.
  const month = periodRange({ kind: 'this-month' }, today);
  const mon = monthLabel(today.slice(0, 7)).slice(0, 3);
  const cents = (x: number) => Math.round(x * 100) / 100;
  // Your share of a deal: its amount split by the shares in force on the deal's Kyiv day.
  const mine = (d: Deal) => (me && data.periods.length ? (d.amount_eur * (periodAt(data.periods, kyivDateOf(d.occurred_at)).parts[me.id] ?? 0)) / 100 : 0);
  const myIncome = cents(doneDeals(data.deals).filter((d) => inRange(kyivDateOf(d.occurred_at), month)).reduce((s, d) => s + mine(d), 0));
  const myPaid = me
    ? cents(data.payouts.filter((p) => inRange(p.date, month)).reduce((s, p) => s + (payoutBreakdown(p, data.expenses, data.periods).total[me.id] ?? 0), 0))
    : 0;
  const cur = currentPeriod(data.periods, today);
  const myPct = me ? cur?.parts[me.id] ?? 0 : 0;
  const myShare = me ? sharesOf(t.balance, cur)[me.id] ?? 0 : 0;
  const pending = invested(data.expenses);
  const myInvested = me ? pending[me.id] ?? 0 : 0;

  const payouts = [...data.payouts]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, LATEST);
  const deals = [...doneDeals(data.deals)].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).slice(0, LATEST);
  const idle = data.bots.filter((b) => !b.archived_at && !data.farm.some((e) => e.bot_id === b.id && e.date === today));
  const waiting = data.expenses
    .filter((x) => x.payout_id == null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return (
    <section>
      <div className="hero">
        <div>
          <h1>Dashboard</h1>
          <p className="wl">Your share on G2G now</p>
          <div className="bal" data-testid="my-share" aria-live="polite"><Money value={myShare} /></div>
          {myInvested > 0 && <p className="sub">+ {eur(myInvested)} invested, waiting to be returned</p>}
          <dl className="trio" data-testid="dash-trio">
            <div><dt>G2G now</dt><dd>{eur(t.balance)}</dd></div>
            <div><dt>Your share</dt><dd>{pctFmt.format(myPct)}%</dd></div>
            <div><dt>Income, {mon}<Hint label="Income" text="Your share of this month's deals, by the shares in force on each deal's day." /></dt><dd>{eur(myIncome)}</dd></div>
            <div><dt>Paid out, {mon}<Hint label="Paid out" text="Your part of this month's payouts: share of profit plus investments returned, after G2G's withdrawal fee where one was entered." /></dt><dd>{eur(myPaid)}</dd></div>
          </dl>
        </div>
        <div className="pn">
          <div className="ph"><h2>Income split</h2></div>
          <NetDiagram pulse={0} />
        </div>
      </div>

      <div className="row3">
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
                      <small>{[`withdrawn ${eur(p.amount_eur)}`, r.fee > 0 ? `fee ${eur(r.fee)}` : '', `${by(p.created_by)} received ${eur(r.received)}`].filter(Boolean).join(' · ')}</small>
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
          <div className="ph"><h2>Latest deals</h2><Link className="lnk" to="/deals">All deals</Link></div>
          {deals.length ? (
            <ul className="dep">
              {deals.map((d) => {
                const bot = data.bots.find((b) => b.id === d.bot_id);
                return (
                  <li key={d.id}>
                    <span className="sd" style={{ background: bot?.color }} />
                    <span className="t">{dm(kyivDateOf(d.occurred_at))} · {bot ? shortN(bot.name) : 'Unknown bot'}<small>{d.gold_qty ? `${int(d.gold_qty)}g · ` : ''}entered by {by(d.created_by)}</small></span>
                    <b><span>{eur(d.amount_eur, true)}</span><small>your share {eur(cents(mine(d)))}</small></b>
                  </li>
                );
              })}
            </ul>
          ) : <p className="empty">No deals yet.</p>}
        </div>

        <div className="pn">
          <div className="ph"><h2>Attention</h2></div>
          {idle.length || waiting.length ? (
            <ul className="al">
              {idle.map((b) => (
                <li key={b.id}><Icon name="warn" size={20} /><div><b>{`${shortN(b.name)}: not logged today`}</b><Link className="lnk" to="/farm">Log it</Link></div></li>
              ))}
              {waiting.map((x) => (
                <li key={x.id}><Icon name="warn" size={20} /><div><b>{`${by(x.paid_by)} · ${x.note || KIND[x.kind]} ${eur(x.amount_eur)} waits to be returned`}</b></div></li>
              ))}
            </ul>
          ) : <p className="empty">All clear.</p>}
        </div>
      </div>

      <PayoutDetails payout={shown} onClose={() => setShown(null)} />
    </section>
  );
}
