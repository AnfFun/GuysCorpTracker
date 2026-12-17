import { useState } from 'react';
import { deleteRow, restoreRow } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivDateOf, kyivTimeOf, kyivToday } from '../lib/dates';
import { dm, eur, whereN } from '../lib/format';
import { sumEur } from '../lib/money';
import { initialOf, nameOf } from '../lib/people';
import { inRange, periodRange, type Period } from '../lib/period';
import { PeriodPicker } from '../ui/PeriodPicker';
import type { Deal } from '../lib/types';
import { useToast } from '../shell/Toast';
import { BotTag } from '../ui/BotTag';
import { Gold } from '../ui/Gold';
import { Icon } from '../ui/Icon';
import { ShowMore, useShowMore } from '../ui/ShowMore';

/** Every deal, with its own server and period filters (all time by default). */
export function DealsTable({ onEdit, period: start = { kind: 'all' } }: { onEdit: (d: Deal) => void; period?: Period }) {
  const { data, reload } = useData();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [period, setPeriod] = useState<Period>(start);
  const range = periodRange(period, kyivToday());
  const bots = data.bots.filter((b) => !b.archived_at || data.deals.some((d) => d.bot_id === b.id));
  const list = data.deals
    .filter((d) => (filter === 'all' || d.bot_id === filter) && inRange(kyivDateOf(d.occurred_at), range))
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const withGold = list.filter((d) => d.gold_qty > 0);
  const page = useShowMore(list, `${filter}|${range.from}|${range.to}`);

  async function remove(d: Deal) {
    try {
      const old = await deleteRow('deals', d.id);
      await reload();
      toast.show(`Deal of ${eur(d.amount_eur)} deleted`, async () => {
        await restoreRow('deals', old);
        await reload();
      });
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <div className="pn">
      <div className="ph">
        <h2>All deals</h2>
        <div className="chips">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All servers</button>
          {bots.map((b) => (
            <button type="button" key={b.id} aria-pressed={filter === b.id} onClick={() => setFilter(b.id)}>
              <i style={{ ['--c' as string]: b.color }} />{whereN(b.name)}
            </button>
          ))}
        </div>
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>
      <div className="scroll">
        <table id="dtab">
          <thead><tr><th>Date</th><th>Bot &amp; where</th><th className="n">Gold in the deal</th><th className="n">Final amount</th><th>By</th><th><span hidden>Actions</span></th></tr></thead>
          <tbody>
            {list.length ? page.visible.map((d) => (
              <tr key={d.id}>
                <td>{dm(kyivDateOf(d.occurred_at))} <span className="mut">{kyivTimeOf(d.occurred_at)}</span></td>
                <td><BotTag bot={data.bots.find((b) => b.id === d.bot_id)} where />{d.source === 'manual' && <> <span className="tag2">manual</span></>}</td>
                <td className="n">{d.gold_qty ? <Gold value={d.gold_qty} short /> : <span className="mut">—</span>}</td>
                <td className="n"><b>{eur(d.amount_eur)}</b>{d.status === 'in_progress' && <small>in progress on G2G</small>}</td>
                <td><span className="rd sm" title={`Entered by ${nameOf(data.profiles, d.created_by)}`}>{initialOf(data.profiles, d.created_by)}</span></td>
                <td>
                  <div className="act">
                    <button type="button" aria-label="Edit deal" onClick={() => onEdit(d)}><Icon name="edit" size={18} /></button>
                    <button type="button" aria-label="Delete deal" onClick={() => void remove(d)}><Icon name="del" size={18} /></button>
                  </div>
                </td>
              </tr>
            )) : <tr><td colSpan={6} className="mut">No deals yet</td></tr>}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total</td>
              <td className="n">{withGold.length ? <Gold value={withGold.reduce((s, d) => s + d.gold_qty, 0)} short /> : ''}</td>
              <td className="n">{eur(sumEur(list, (d) => d.amount_eur))}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
