import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { kyivDateOf, kyivTimeOf, kyivToday } from '../lib/dates';
import { dealTotals } from '../lib/figures';
import { dm, eur, whereN } from '../lib/format';
import { dealShare } from '../lib/money';
import { initialOf, nameOf } from '../lib/people';
import { inRange, periodRange, type Period } from '../lib/period';
import { PeriodPicker } from '../ui/PeriodPicker';
import { PLATFORM_OPTIONS, platformName } from '../lib/platforms';
import type { Deal, Platform } from '../lib/types';
import { useToast } from '../shell/Toast';
import { BotTag } from '../ui/BotTag';
import { Dropdown } from '../ui/Dropdown';
import { Gold } from '../ui/Gold';
import { Icon } from '../ui/Icon';
import { ShowMore, useShowMore } from '../ui/ShowMore';
import { removeDeal } from './dealActions';
import { reach, useLinkedRow, type Linked } from './linked';

/** Every deal, with its own server, platform and period filters (everything by default). */
export function DealsTable({ onEdit, period: start = { kind: 'all' }, link }: { onEdit: (d: Deal) => void; period?: Period; link?: Linked | null }) {
  const { data, reload } = useData();
  const { me } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');
  const [period, setPeriod] = useState<Period>(start);
  const range = periodRange(period, kyivToday());
  const bots = data.bots.filter((b) => !b.archived_at || data.deals.some((d) => d.bot_id === b.id));
  const list = data.deals
    .filter((d) => (filter === 'all' || d.bot_id === filter) && (platform === 'all' || d.platform === platform) && inRange(kyivDateOf(d.occurred_at), range))
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  // What the partner looking gets of a deal, as on the dashboard.
  const mine = (d: Deal) => dealShare(d, data.periods, me?.id);
  const t = dealTotals(list, data.periods, me?.id);
  const ids = list.map((d) => d.id);
  const page = useShowMore(list, `${filter}|${platform}|${range.from}|${range.to}`, reach(link, ids));
  const at = useLinkedRow(link, ids);
  // Filters that hide the deal the page was opened for are taken off; picked later, they stay.
  useEffect(() => {
    if (!link || ids.includes(link.id)) return;
    setFilter('all');
    setPlatform('all');
    setPeriod({ kind: 'all' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link?.key]);

  async function remove(d: Deal) {
    try {
      await removeDeal(d, { reload, show: toast.show });
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <div className="pn">
      <div className="ph">
        <h2>All deals</h2>
        <div className="filters">
          <Dropdown label="Server" value={filter} options={[{ value: 'all', label: 'All servers' }, ...bots.map((b) => ({ value: b.id, label: whereN(b.name) }))]} onChange={setFilter} />
          <Dropdown label="Platform" value={platform} options={[{ value: 'all', label: 'All platforms' }, ...PLATFORM_OPTIONS]} onChange={setPlatform} />
          <PeriodPicker value={period} onChange={setPeriod} />
        </div>
      </div>
      <div className="scroll">
        <table id="dtab">
          <thead><tr><th>Date</th><th>Bot &amp; where</th><th className="n">Gold in the deal</th><th className="n">Final amount</th><th>By</th><th><span hidden>Actions</span></th></tr></thead>
          <tbody>
            {list.length ? page.visible.map((d) => (
              <tr key={d.id} {...at(d.id)}>
                <td>{dm(kyivDateOf(d.occurred_at))} <span className="mut">{kyivTimeOf(d.occurred_at)}</span></td>
                <td><BotTag bot={data.bots.find((b) => b.id === d.bot_id)} where /> <span className="tag2">{platformName(d.platform)}</span></td>
                <td className="n">{d.gold_qty ? <Gold value={d.gold_qty} short /> : <span className="mut">—</span>}</td>
                <td className="n"><b>{eur(d.amount_eur)}</b><small>your share {eur(mine(d))}</small>{d.status === 'in_progress' && <small>in progress on {platformName(d.platform)}</small>}</td>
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
              <td className="n">{t.gold > 0 ? <Gold value={t.gold} short /> : ''}</td>
              <td className="n">{eur(t.amount)}{list.length > 0 && <small>your share {eur(t.mine)}</small>}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
