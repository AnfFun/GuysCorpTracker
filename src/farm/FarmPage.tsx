import { useState } from 'react';
import { useData } from '../data/DataProvider';
import { addDays, kyivToday } from '../lib/dates';
import { one, plural, pricePerGold, eur, rel, shortN } from '../lib/format';
import { avgPricePerGold, earn, farmTotals } from '../lib/money';
import { periodRange, type Period } from '../lib/period';
import { Gold } from '../ui/Gold';
import { Icon } from '../ui/Icon';
import { BotCards } from './BotCards';
import { EntryForm, type Focus } from './EntryForm';
import { FarmByMonth } from './FarmByMonth';
import { FarmChart } from './FarmChart';
import { FarmPeriod } from './FarmPeriod';
import { HistoryTable } from './HistoryTable';
import { NewBotDialog } from './NewBotDialog';

export function FarmPage() {
  const { data } = useData();
  const today = kyivToday();
  const weekFrom = addDays(today, -6);
  const bots = data.bots.filter((b) => !b.archived_at);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [newBot, setNewBot] = useState(false);
  const [period, setPeriod] = useState<Period>({ kind: 'all' });
  const range = periodRange(period, today);
  const pickMonth = (month: string) => {
    setPeriod({ kind: 'month', month });
    document.querySelector('.period')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };
  const log = (botId: string, date?: string) => setFocus({ botId, date, n: (focus?.n ?? 0) + 1 });

  const lastDate = data.farm.reduce((m, e) => (e.date > m ? e.date : m), '');
  const week = farmTotals(data.farm, weekFrom);
  const price = avgPricePerGold(data.deals, today);
  const lineName = data.lines[0]?.name ?? 'WoWForever';

  const logToday = () => {
    const next = bots.find((b) => !data.farm.some((e) => e.bot_id === b.id && e.date === today)) ?? bots[0];
    if (next) log(next.id);
  };

  return (
    <section>
      <div className="vh">
        <div>
          <h1>Gold farm</h1>
          <p className="sub">{lineName} line · {bots.length} {plural(bots.length, ['bot', 'bots'])} · last entry {lastDate ? rel(lastDate, today) : 'none yet'}</p>
        </div>
        <div className="acts"><button className="btn pri" type="button" onClick={logToday} disabled={!bots.length}><Icon name="plus" />Log today</button></div>
      </div>

      <div className="pn">
        <div className="ph"><h2>{lineName} line</h2><span className="mut">gold per hour, last entry per bot</span></div>
        <ol className="ml">
          {bots.map((b) => {
            const l = data.farm.filter((e) => e.bot_id === b.id).sort((x, y) => x.date.localeCompare(y.date)).pop();
            return (
              <li key={b.id}>
                <i />
                <b><em style={{ ['--c' as string]: b.color }} />{shortN(b.name)}</b>
                <strong>{l ? <>{one(l.gold_per_hour)}<span className="mut"> g/h</span></> : '—'}</strong>
                <small>{l ? <>{one(l.hours)} h · ≈ <Gold value={earn(l)} short /> · {rel(l.date, today)}</> : 'no entries yet'}</small>
              </li>
            );
          })}
          <li className="x">
            <i />
            <b>Line, 7 days</b>
            <strong>≈ <Gold value={week.gold} short /></strong>
            <small>
              {one(week.hours)} h · {week.hours ? one(week.gold / week.hours) : 0} g/h on average<br />
              {price ? <>≈ {eur(week.gold * price)} at {pricePerGold(price)} per 1g</> : 'no deals in the last 30 days to price it'}
            </small>
          </li>
        </ol>
      </div>

      <FarmPeriod period={period} onChange={setPeriod} />

      <div className="farm">
        <div style={{ display: 'grid', gap: 20 }}>
          <BotCards onLog={(id) => log(id)} onNewBot={() => setNewBot(true)} />
          <FarmChart range={period.kind === 'all' ? undefined : range} />
        </div>
        <EntryForm focus={focus} />
      </div>

      <HistoryTable onEdit={(e) => log(e.bot_id, e.date)} range={range} />
      <FarmByMonth onPick={pickMonth} />
      <NewBotDialog open={newBot} onClose={() => setNewBot(false)} onAdded={(id) => log(id)} />
    </section>
  );
}
