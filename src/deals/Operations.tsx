import { useState } from 'react';
import { deleteRow, restoreRow } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivDateOf } from '../lib/dates';
import { dm, eur, int, whereN } from '../lib/format';
import { doneDeals, totals } from '../lib/money';
import { nameOf } from '../lib/people';
import type { Deal, Expense } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Icon } from '../ui/Icon';
import { ShowMore, useShowMore } from '../ui/ShowMore';
import { ExpenseDialog, KIND } from './ExpenseDialog';

interface Row {
  key: string;
  date: string;
  income: boolean;
  amount: number;
  text: string;
  sub: string;
  deal?: Deal;
  expense?: Expense;
}

export function Operations({ onEditDeal }: { onEditDeal: (d: Deal) => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const [dlg, setDlg] = useState<{ open: boolean; expense: Expense | null }>({ open: false, expense: null });
  const t = totals(data.deals, data.expenses);
  const by = (id: string | null) => nameOf(data.profiles, id);

  const rows: Row[] = [
    ...doneDeals(data.deals).map((d) => ({
      key: d.occurred_at + d.id, date: kyivDateOf(d.occurred_at), income: true, amount: d.amount_eur, deal: d,
      text: `Gold · ${whereN(data.bots.find((b) => b.id === d.bot_id)?.name ?? '')}${d.gold_qty ? ` · ${int(d.gold_qty)}g` : ''}`,
      sub: `final amount after commission · entered by ${by(d.created_by)}`,
    })),
    ...data.expenses.map((x) => ({
      key: x.date + 'T99' + x.id, date: x.date, income: false, amount: -x.amount_eur, expense: x,
      text: `${x.note || KIND[x.kind]} (${x.paid_by ? by(x.paid_by) : 'G2G money'})`,
      sub: `${KIND[x.kind]} · entered by ${by(x.created_by)}`,
    })),
  ].sort((a, b) => b.key.localeCompare(a.key));
  const page = useShowMore(rows);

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

  return (
    <div className="pn" id="costs">
      <div className="ph">
        <h2>Operations</h2>
        <button className="btn sm" type="button" onClick={() => setDlg({ open: true, expense: null })}>Add expense</button>
      </div>
      <p className="hint" style={{ margin: '-6px 0 4px' }}>Income is each deal’s final amount after commission, nothing more is deducted. Expenses come off the top; whoever paid gets it back on his balance.</p>
      <dl className="trio" data-testid="op-sum" style={{ margin: '0 0 18px' }}>
        <div><dt>Income</dt><dd>{eur(t.income)}</dd></div>
        <div><dt>Expenses</dt><dd>{eur(-t.expenses)}</dd></div>
        <div><dt>Our profit (potential)</dt><dd>{eur(t.profit)}</dd></div>
      </dl>
      <div className="scroll">
        <table id="ctab">
          <thead><tr><th>Date</th><th>Operation</th><th className="n">Amount</th><th>Description</th><th><span hidden>Actions</span></th></tr></thead>
          <tbody>
            {rows.length ? page.visible.map((o) => (
              <tr key={o.key}>
                <td>{dm(o.date)}</td>
                <td className={o.income ? 'op-in' : 'op-out'}>{o.income ? 'Income' : 'Expense'}</td>
                <td className={'n' + (o.amount < 0 ? ' neg' : '')}>{eur(o.amount, true)}</td>
                <td>{o.text}<small>{o.sub}</small></td>
                <td>
                  <div className="act">
                    {o.deal && <button type="button" aria-label="Edit deal" onClick={() => onEditDeal(o.deal!)}><Icon name="edit" size={18} /></button>}
                    {o.expense && o.expense.kind !== 'fee' && (
                      <>
                        <button type="button" aria-label="Edit expense" onClick={() => setDlg({ open: true, expense: o.expense! })}><Icon name="edit" size={18} /></button>
                        <button type="button" aria-label="Delete expense" onClick={() => void remove(o.expense!)}><Icon name="del" size={18} /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )) : <tr><td colSpan={5} className="mut">No operations yet</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={2}>Our profit (potential)</td><td className="n">{eur(t.profit)}</td><td colSpan={2} /></tr></tfoot>
        </table>
      </div>
      <ShowMore {...page} />
      <ExpenseDialog open={dlg.open} expense={dlg.expense} onClose={() => setDlg({ open: false, expense: null })} />
    </div>
  );
}
