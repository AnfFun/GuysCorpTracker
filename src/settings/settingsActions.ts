import type { ActionCtx } from '../data/actions';
import { addBot, archiveBot, deleteBot, setShares, unarchiveBot, updateMyProfile, type AllData } from '../data/api';
import { toCents } from '../lib/money';
import type { Bot, Profile } from '../lib/types';

const PAL = ['#d63c47', '#cfc7bd', '#8f8197', '#b5835f', '#6f93a6', '#9aa36d'];
const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

export interface BotDraft {
  /** Faction-Type-Region, as Horde-PvP-Europe. */
  name: string;
  vm: string;
}

/** Why it can't be added yet, if it can't. */
export const botProblem = (d: BotDraft, data: AllData): string | null => {
  if (!d.name.trim()) return 'Enter the server and faction.';
  if (!data.lines[0]) return 'There is no line to add the bot to.';
  return null;
};

export async function storeBot(d: BotDraft, data: AllData, { reload, show }: ActionCtx): Promise<Bot> {
  const active = data.bots.filter((b) => !b.archived_at).length;
  const b = await addBot({ line_id: data.lines[0].id, name: d.name.trim(), vm: d.vm.trim() || null, color: PAL[active % PAL.length] });
  await reload();
  show(`${b.name} added`, async () => {
    await deleteBot(b.id);
    await reload();
  });
  return b;
}

export async function retireBot(b: Bot, { reload, show }: ActionCtx): Promise<void> {
  await archiveBot(b.id);
  await reload();
  show(`${b.name} archived. Its deals stay.`, async () => {
    await unarchiveBot(b.id);
    await reload();
  });
}

/** Each partner's percentage, by profile id. */
export type Shares = Record<string, number>;

/** Why these can't be saved, if they can't. The database keeps shares to hundredths of a percent, so more decimals would
 *  be cut on save (33.333 → 33.33). */
export const sharesProblem = (parts: Shares): string | null => {
  const given = Object.values(parts), known = given.filter(Number.isFinite), total = known.reduce((s, x) => s + toCents(x), 0);
  if (known.some((x) => Math.abs(x * 100 - toCents(x)) > 1e-6)) return 'Use at most two decimals, like 33.33';
  if (known.some((x) => x < 0)) return "A share can't be below zero.";
  return known.length === given.length && total === 10000 ? null : `Total: ${pctFmt.format(total / 100)}% (must be 100%)`;
};

export async function storeShares(parts: Shares, { reload, show }: ActionCtx): Promise<void> {
  await setShares(Object.entries(parts).map(([profile_id, pct]) => ({ profile_id, pct: toCents(pct) / 100 })));
  await reload();
  show('Shares saved. They apply from today.');
}

export interface ProfileDraft {
  name: string;
  initial: string;
}

export const profileProblem = (d: ProfileDraft): string | null => {
  if (!d.name.trim()) return 'Enter a display name.';
  if (!d.initial.trim()) return 'Enter an initial.';
  if (d.initial.trim().length > 2) return 'An initial is one or two letters.';
  return null;
};

/** One's own profile: the database lets nobody change another's. */
export async function storeProfile(d: ProfileDraft, me: Profile, { reload, show, refreshMe }: ActionCtx & { refreshMe: () => Promise<void> }): Promise<void> {
  await updateMyProfile(me.id, { display_name: d.name.trim(), initial: d.initial.trim().toUpperCase() });
  await Promise.all([refreshMe(), reload()]);
  show('Profile saved');
}
