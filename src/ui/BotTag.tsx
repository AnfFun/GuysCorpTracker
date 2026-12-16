import { whereN } from '../lib/format';
import type { Bot } from '../lib/types';

/** A bot's colour mark and name; `where` shows it as region-type-faction (EU-PVP-Alliance). */
export function BotTag({ bot, where = false }: { bot: Bot | undefined; where?: boolean }) {
  if (!bot) return <span className="bt mut">Unknown bot</span>;
  return (
    <span className="bt">
      <i style={{ ['--c' as string]: bot.color }} />
      {where ? whereN(bot.name) : bot.name}
      {bot.archived_at && <span className="tag2">archived</span>}
    </span>
  );
}
