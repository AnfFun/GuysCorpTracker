import { useState } from 'react';
import { deleteRow, restoreRow } from '../data/api';
import { useData } from '../data/DataProvider';
import { dm, dmy, one, shortN } from '../lib/format';
import { earn } from '../lib/money';
import { initialOf, nameOf } from '../lib/people';
import { inRange, type Range } from '../lib/period';
import type { FarmEntry } from '../lib/types';
import { useToast } from '../shell/Toast';
import { BotTag } from '../ui/BotTag';
import { Gold } from '../ui/Gold';
import { Icon } from '../ui/Icon';
import { ShowMore, useShowMore } from '../ui/ShowMore';

const ALL: Range = { from: null, to: null };

export function HistoryTable({ onEdit, range = ALL }: { onEdit: (e: FarmEntry) => void; range?: Range }) {
  const { data, reload } = useData();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const botsWithRows = data.bots.filter((b) => !b.archived_at || data.farm.some((e) => e.bot_id === b.id));
  const list = data.farm
    .filter((e) => (filter === 'all' || e.bot_id === filter) && inRange(e.date, range))
    .sort((a, b) => b.date.localeCompare(a.date) || a.bot_id.localeCompare(b.bot_id));
  const page = useShowMore(list, `${filter}|${range.from}|${range.to}`);

  async function remove(e: FarmEntry) {
    try {
      const old = await deleteRow('farm_entries', e.id);
      await reload();
      const bot = data.bots.find((b) => b.id === e.bot_id);
      toast.show(`Entry ${shortN(bot?.name ?? '')} for ${dm(e.date)} deleted`, async () => {
        await restoreRow('farm_entries', old);
        await reload();
      });
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <div className="pn">
      <div className="ph">
        <h2>Entry history</h2>
        <div className="chips">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All bots</button>
          {botsWithRows.map((b) => (
            <button type="button" key={b.id} aria-pressed={filter === b.id} onClick={() => setFilter(b.id)}>
              <i style={{ ['--c' as string]: b.color }} />{shortN(b.name)}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll">
        <table id="ftab">
          <thead>
            <tr><th>Date</th><th>Bot</th><th className="n">Gold per hour</th><th className="n">Hours</th><th className="n">≈ Gold earned</th><th>Note</th><th>By</th><th><span hidden>Actions</span></th></tr>
          </thead>
          <tbody>
            {list.length ? page.visible.map((r) => (
              <tr key={r.id}>
                <td>{dmy(r.date)}</td>
                <td><BotTag bot={data.bots.find((b) => b.id === r.bot_id)} /></td>
                <td className="n">{one(r.gold_per_hour)}<span className="mut"> g/h</span></td>
                <td className="n">{one(r.hours)} h</td>
                <td className="n"><b><Gold value={earn(r)} short /></b></td>
                <td className="note">{r.note}</td>
                <td><span className="rd sm" title={`Entered by ${nameOf(data.profiles, r.created_by)}`}>{initialOf(data.profiles, r.created_by)}</span></td>
                <td>
                  <div className="act">
                    <button type="button" aria-label="Edit entry" onClick={() => onEdit(r)}><Icon name="edit" size={18} /></button>
                    <button type="button" aria-label="Delete entry" onClick={() => void remove(r)}><Icon name="del" size={18} /></button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan={8} className="mut">No entries yet</td></tr>
            )}
          </tbody>
          {list.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                <td className="n">{one(list.reduce((s, r) => s + (r.hours || 0), 0))} h</td>
                <td className="n"><Gold value={list.reduce((s, r) => s + earn(r), 0)} short /></td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <ShowMore {...page} />
    </div>
  );
}
