import { inkOn } from '../lib/color';
import { archiveBot, deleteBot, unarchiveBot } from '../data/api';
import { useData } from '../data/DataProvider';
import { addDays, kyivToday } from '../lib/dates';
import { one, rel, shortN } from '../lib/format';
import { earn, farmTotals } from '../lib/money';
import type { Bot } from '../lib/types';
import { useToast } from '../shell/Toast';
import { Gold } from '../ui/Gold';
import { Icon } from '../ui/Icon';

export function BotCards({ onLog, onNewBot }: { onLog: (botId: string) => void; onNewBot: () => void }) {
  const { data, reload } = useData();
  const toast = useToast();
  const today = kyivToday();
  const weekFrom = addDays(today, -6);
  const bots = data.bots.filter((b) => !b.archived_at);
  const hasRecords = (id: string) => data.farm.some((e) => e.bot_id === id) || data.deals.some((d) => d.bot_id === id);

  async function archive(b: Bot) {
    try {
      await archiveBot(b.id);
      await reload();
      toast.show(`${b.name} archived. Its history stays.`, async () => {
        await unarchiveBot(b.id);
        await reload();
      });
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
  }

  async function remove(b: Bot) {
    try {
      await deleteBot(b.id);
      await reload();
      toast.show(`${b.name} deleted`);
    } catch (x) {
      toast.show(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <div className="stnw">
      {bots.map((b) => {
        const last = data.farm.filter((e) => e.bot_id === b.id).sort((x, y) => x.date.localeCompare(y.date)).pop();
        const used = hasRecords(b.id);
        return (
          <article className="stn" style={{ ['--c' as string]: b.color }} key={b.id}>
            <div className="sh">
              <div><b>{b.name}</b><span>VM {b.vm || 'not set'}</span></div>
              <div className="act">
                <span className="tag" style={{ color: inkOn(b.color) }}>{shortN(b.name).split(' ').pop()}</span>
                {used ? (
                  <button type="button" aria-label={`Archive ${b.name}`} title="Archive bot" onClick={() => void archive(b)}><Icon name="archive" size={18} /></button>
                ) : (
                  <button type="button" aria-label={`Delete ${b.name}`} title="Delete bot" onClick={() => void remove(b)}><Icon name="del" size={18} /></button>
                )}
              </div>
            </div>
            {last ? (
              <>
                <div className="sb">
                  <div><i /><dl><dt>Gold per hour</dt><dd>{one(last.gold_per_hour)}<span className="mut"> g/h</span></dd></dl></div>
                  <div><i /><dl><dt>Hours</dt><dd>{one(last.hours)} h</dd></dl></div>
                  <div><i /><dl><dt>≈ Earned</dt><dd><Gold value={earn(last)} short /></dd></dl></div>
                  <div><i /><dl><dt>7 days</dt><dd><Gold value={farmTotals(data.farm, weekFrom, b.id).gold} short /></dd></dl></div>
                </div>
                <p className="sf">
                  {last.date < today ? <span className="warn">Last entry {rel(last.date, today)}, none today</span> : <span className="okt">Logged today</span>}
                  <button className="lnk" type="button" onClick={() => onLog(b.id)}>{last.date < today ? 'Log' : 'Edit'} <Icon name="arrow" size={16} /></button>
                </p>
              </>
            ) : (
              <p className="sf"><span className="mut">No entries yet</span><button className="lnk" type="button" onClick={() => onLog(b.id)}>Log first <Icon name="arrow" size={16} /></button></p>
            )}
          </article>
        );
      })}
      <button className="stn add" type="button" onClick={onNewBot}><Icon name="plus" size={26} />New station: bot</button>
    </div>
  );
}
