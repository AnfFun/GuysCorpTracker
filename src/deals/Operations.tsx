import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { deletePayout, deleteRow, restoreRow, savePayout } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivDateOf } from '../lib/dates';
import { moneyIn } from '../lib/figures';
import { dm, eur, int, whereN } from '../lib/format';
import { doneDeals, isShared, leftEur, onPlatforms, payoutBreakdown, toCents } from '../lib/money';
import { inRange, type Range } from '../lib/period';
import { nameOf } from '../lib/people';
import { platformName } from '../lib/platforms';
import type { Deal, Expense, Payout } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { ShowMore, useShowMore } from '../ui/ShowMore';
import { ExpenseDialog, KIND } from './ExpenseDialog';
import { reach, useLinkedRow, type Linked } from './linked';
import { PayoutDetails } from './PayoutDetails';
import { PayoutDialog } from './PayoutDialog';

interface Row {
  key: string;
  date: string;
  /** When it was entered, to order operations of the same day. */
  at: string;
  kind: 'income' | 'expense' | 'payout';
  amount: number;
  text: string;
  sub: string;
  deal?: Deal;
  expense?: Expense;
  payout?: Payout;
}

const OP = { income: 'Income', expense: 'Expense', payout: 'Payout' };

const ALL: Range = { from: null, to: null };

export function Operations({ onEditDeal, range = ALL, link }: { onEditDeal: (d: Deal) => void; range?: Range; link?: Linked | null }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const [dlg, setDlg] = useState<{ open: boolean; expense: Expense | null }>({ open: false, expense: null });
  const [pdlg, setPdlg] = useState<{ open: boolean; payout: Payout | null }>({ open: false, payout: null });
  const [shown, setShown] = useState<Payout | null>(null);
  const t = onPlatforms(data.deals, data.payouts);
  const owner = !!me?.is_owner;
  const by = (id: string | null) => nameOf(data.profiles, id);
  const what = (x: Expense) => x.note || KIND[x.kind];

  const rows: Row[] = [
    ...doneDeals(data.deals).map((d): Row => ({
      key: d.id, date: kyivDateOf(d.occurred_at), at: d.created_at ?? d.occurred_at, kind: 'income', amount: d.amount_eur, deal: d,
      text: `Gold · ${whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? '')}${d.gold_qty ? ` · ${int(d.gold_qty)}g` : ''}`,
      sub: `final amount after commission · ${platformName(d.platform)} · entered by ${by(d.created_by)}`,
    })),
    ...data.expenses.map((x): Row => {
      // The payouts that returned it: a subscription or service whole, Other spending a part at a time.
      const ps = data.payouts.filter((q) => q.id === x.payout_id || (x.returns ?? []).some((r) => r.payout_id === q.id))
        .sort((a, b) => a.date.localeCompare(b.date));
      const left = isShared(x.kind) ? (x.payout_id ? 0 : x.amount_eur) : leftEur(x);
      const status = ps.length && left <= 0 ? `returned in payout${ps.length > 1 ? 's' : ''} of ${ps.map((q) => dm(q.date)).join(', ')}`
        : isShared(x.kind) ? `shared, paid by ${by(x.paid_by)}, returned in the next payout`
          : ps.length ? `${eur((toCents(x.amount_eur) - toCents(left)) / 100)} of ${eur(x.amount_eur)} returned, ${eur(left)} to return`
            : `invested by ${by(x.paid_by)}, to return`;
      return {
        key: x.id, date: x.date, at: x.created_at ?? '', kind: 'expense', amount: x.amount_eur, expense: x,
        text: `${what(x)} (${by(x.paid_by)})`,
        sub: `${status} · ${KIND[x.kind]} · entered by ${by(x.created_by)}`,
      };
    }),
    ...data.payouts.map((p): Row => {
      const back = payoutBreakdown(p, data.expenses, data.periods).returned;
      return {
        key: p.id, date: p.date, at: p.created_at ?? '', kind: 'payout', amount: -p.amount_eur, payout: p,
        text: 'Payout' + (p.note ? ` · ${p.note}` : ''),
        sub: `from ${platformName(p.platform)} · ${back.length ? 'returned: ' + back.map((x) => `${by(x.paid_by)} · ${what(x)} ${eur(x.amount_eur)}`).join(', ') : 'no expenses returned'} · entered by ${by(p.created_by)}`,
      };
    }),
  ].filter((o) => inRange(o.date, range))
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || b.key.localeCompare(a.key));
  const ids = rows.map((o) => o.key);
  const page = useShowMore(rows, `${range.from}|${range.to}`, reach(link, ids));
  const at = useLinkedRow(link, ids);
  // Income and Paid out follow the period; On platforms now is always the whole balance.
  const { income, paidOut } = moneyIn(data, range);

  async function remove(x: Expense) {
    try {
      const old = await deleteRow('expenses', x.id);
      await reload();
      toast.show(`Expense ${eur(x.amount_eur)} deleted`, async () => {
        await restoreRow('expenses', old);
        await reload();
      });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : String(e));
    }
  }

  async function removePayout(p: Payout) {
    try {
      const gone = await deletePayout(p.id);
      await reload();
      toast.show(`Payout ${eur(p.amount_eur)} deleted`, async () => {
        await savePayout(gone);
        await reload();
      });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="pn" id="costs">
      <div className="ph">
        <h2>Operations</h2>
        <div className="btns">
          <button className="btn sm" type="button" onClick={() => setDlg({ open: true, expense: null })}>Add expense</button>
          {owner && <button className="btn sm pri" type="button" onClick={() => setPdlg({ open: true, payout: null })}>Add payout</button>}
        </div>
      </div>
      <p className="hint" style={{ margin: '-6px 0 4px' }}>Income is each deal’s final amount after commission. Subscriptions and services go back to whoever paid in the next payout; Other spending goes back when Vlad picks it. The rest of each payout is split by shares.</p>
      <dl className="trio" data-testid="op-sum" style={{ margin: '0 0 18px' }}>
        <div><dt>Income</dt><dd>{eur(income)}</dd></div>
        <div><dt>Paid out</dt><dd>{eur(paidOut)}</dd></div>
        <div><dt>On platforms now</dt><dd>{eur(t.balance)}</dd></div>
      </dl>
      <div className="scroll">
        <table id="ctab">
          <thead><tr><th>Date</th><th>Operation</th><th className="n">Amount</th><th>Description</th><th><span hidden>Actions</span></th></tr></thead>
          <tbody>
            {rows.length ? page.visible.map((o) => (
              <tr key={o.key} {...at(o.key)} className={[o.payout && 'clk', o.key === link?.id && 'here'].filter(Boolean).join(' ') || undefined} onClick={o.payout ? () => setShown(o.payout!) : undefined}>
                <td>{dm(o.date)}</td>
                <td className={o.kind === 'income' ? 'op-in' : o.kind === 'payout' ? 'op-out' : 'mut'}>{OP[o.kind]}</td>
                {o.kind === 'expense'
                  ? <td className="n mut">{eur(o.amount)}</td>
                  : <td className={'n' + (o.amount < 0 ? ' neg' : '')}>{eur(o.amount, true)}</td>}
                <td>{o.payout ? <button type="button" className="rowlink" title="Show who gets what">{o.text}</button> : o.text}<small>{o.sub}</small></td>
                <td>
                  <div className="act">
                    {o.deal && <button type="button" aria-label="Edit deal" onClick={() => onEditDeal(o.deal!)}><Icon name="edit" size={18} /></button>}
                    {o.expense && o.expense.payout_id == null && !o.expense.returns?.length && (
                      <>
                        <button type="button" aria-label="Edit expense" onClick={() => setDlg({ open: true, expense: o.expense! })}><Icon name="edit" size={18} /></button>
                        <button type="button" aria-label="Delete expense" onClick={() => void remove(o.expense!)}><Icon name="del" size={18} /></button>
                      </>
                    )}
                    {o.payout && owner && (
                      <>
                        <button type="button" aria-label="Edit payout" onClick={(e) => { e.stopPropagation(); setPdlg({ open: true, payout: o.payout! }); }}><Icon name="edit" size={18} /></button>
                        <button type="button" aria-label="Delete payout" onClick={(e) => { e.stopPropagation(); void removePayout(o.payout!); }}><Icon name="del" size={18} /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )) : <tr><td colSpan={5} className="mut">No operations yet</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={2}>On platforms now</td><td className="n">{eur(t.balance)}</td><td colSpan={2} /></tr></tfoot>
        </table>
      </div>
      <ShowMore {...page} />
      <ExpenseDialog open={dlg.open} expense={dlg.expense} onClose={() => setDlg({ open: false, expense: null })} />
      <PayoutDialog open={pdlg.open} payout={pdlg.payout} onClose={() => setPdlg({ open: false, payout: null })} />
      <PayoutDetails payout={shown} onClose={() => setShown(null)} />
    </div>
  );
}
