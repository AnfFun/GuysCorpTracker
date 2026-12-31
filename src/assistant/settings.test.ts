import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { env, world } from '../test/assistant';
import { B, M, PVE, V, vlad } from '../test/fixtures';
import { cardText, saveCard, staleReason } from './cards';
import { PROPOSE } from './propose';
import type { Card } from './types';

const api = vi.hoisted(() => ({ addBot: vi.fn(), archiveBot: vi.fn(), unarchiveBot: vi.fn(), deleteBot: vi.fn(), setShares: vi.fn(), updateMyProfile: vi.fn() }));
vi.mock('../data/api', () => api);
let data: AllData, card: Card;
const set = (p: Partial<Card>) => { card = { ...card, ...p }; };
const refreshMe = vi.fn(), show = vi.fn();
const ctx = () => ({ data, reload: vi.fn(async () => data), show, refreshMe });
const call = (tool: string, input: object, over = {}) => PROPOSE[tool](input, env({ data, ...over }));
const refused = (tool: string, input: object, over = {}) => { const a = call(tool, input, over); expect(a.card).toBeUndefined(); expect(a.isError).toBe(true); return a.content; };
const made = (tool: string, input: object, over = {}): Card => { const a = call(tool, input, over); if (!a.card) throw new Error(a.content); return a.card; };
const lines = (c: Card) => cardText(c, data).lines.map((l) => (l.was ? `${l.label}: ${l.was} → ${l.now}` : `${l.label}: ${l.now}`));
const byVlad = { me: vlad };

beforeEach(() => {
  data = world();
  for (const f of [...Object.values(api), refreshMe, show]) f.mockReset();
  api.addBot.mockResolvedValue({ id: 'new', name: 'Horde-PvP-Europe' });
});

test('a new bot, by the name of the form or by the one the site shows', async () => {
  card = made('propose_bot', { op: 'add', name: 'Horde-PvP-Europe', vm: 'Project_1' });
  expect(cardText(card, data)).toEqual({ title: 'New bot', button: 'Add bot', lines: [{ label: 'Server and faction', now: 'Horde-PvP-Europe' }, { label: 'Shown as', now: 'EU-PVP-Horde' }, { label: 'VM', now: 'Project_1' }] });
  expect(lines(made('propose_bot', { op: 'add', name: 'eu-pvp-horde' }))[0]).toBe('Server and faction: Horde-PvP-Europe');
  expect(lines(made('propose_bot', { op: 'add', name: 'US-PVE-Alliance' }))[0]).toBe('Server and faction: Alliance-PvE-America');
  await saveCard(card, ctx(), set);
  expect(api.addBot).toHaveBeenCalledWith(expect.objectContaining({ name: 'Horde-PvP-Europe', vm: 'Project_1' }));
  expect(card.state).toBe('saved');
});

test('a bot that is there already is not added again, not even by a card made before', () => {
  expect(refused('propose_bot', { op: 'add', name: 'EU-PVE-Alliance' })).toContain('already');
  expect(refused('propose_bot', { op: 'add' })).toContain('name');
  const c = made('propose_bot', { op: 'add', name: 'Horde-PvP-Europe' });
  data = { ...data, bots: [...data.bots, { ...data.bots[0], id: 'h', name: 'Horde-PvP-Europe' }] };
  expect(staleReason(c, data)).toBe('There is already a bot with this name.');
});

test('a bot is archived, and an archived one is not offered again', async () => {
  card = made('propose_bot', { op: 'archive', bot: 'EU-PVE-Alliance' });
  expect(cardText(card, data)).toEqual({ title: 'Archive bot', button: 'Archive', lines: [{ label: 'Bot', now: 'EU-PVE-Alliance' }, { label: 'Its deals', now: 'Stay' }] });
  await saveCard(card, ctx(), set);
  expect(api.archiveBot).toHaveBeenCalledWith(PVE);
  data.bots[1].archived_at = '2026-12-31T10:00:00Z';
  expect(refused('propose_bot', { op: 'archive', bot: 'EU-PVE-Alliance' })).toContain('Active bots: EU-PVP-Alliance.');
  expect(staleReason(card, data)).toBe('This bot is archived already.');
});

test('only Vlad has a card for shares', () => {
  expect(refused('propose_shares', { vlad: 40, max: 30, bogdan: 30 })).toMatch(/Only Vlad/);
});

test('shares come all three together, make 100%, and apply from today', async () => {
  expect(refused('propose_shares', { vlad: 40, max: 30 }, byVlad)).toContain('bogdan');
  expect(refused('propose_shares', { vlad: 40, max: 30, bogdan: 20 }, byVlad)).toContain('Total: 90% (must be 100%)');
  expect(refused('propose_shares', { vlad: 33.333, max: 33.333, bogdan: 33.334 }, byVlad)).toContain('two decimals');
  expect(refused('propose_shares', { vlad: 50, max: 25, bogdan: 25 }, byVlad)).toContain('Nothing changes');
  card = made('propose_shares', { vlad: 50, max: 30, bogdan: 20 }, byVlad);
  expect(cardText(card, data)).toMatchObject({ title: 'New shares', button: 'Save shares' });
  expect(lines(card)).toEqual(['Vlad: 50%', 'Max: 25% → 30%', 'Bogdan: 25% → 20%', 'Apply: From today']);
  await saveCard(card, ctx(), set);
  expect(api.setShares).toHaveBeenCalledWith(expect.arrayContaining([{ profile_id: V, pct: 50 }, { profile_id: M, pct: 30 }, { profile_id: B, pct: 20 }]));
  card = made('propose_shares', { vlad: 60, max: 20, bogdan: 20 }, byVlad);
  data = { ...data, periods: [...data.periods, { id: 'p2', starts_on: '2026-12-31', parts: { [V]: 50, [M]: 30, [B]: 20 } }] };
  await saveCard(card, ctx(), set);
  expect(card).toMatchObject({ state: 'open', error: 'The shares were changed in the meantime.' });
});

test('a profile change is one’s own, and the page hears of it', async () => {
  expect(refused('propose_profile', {})).toContain('name');
  expect(refused('propose_profile', { name: 'Max' })).toContain('Nothing changes');
  expect(refused('propose_profile', { initial: 'MAX' })).toContain('one or two letters');
  card = made('propose_profile', { name: 'Maks', initial: 'mk' });
  expect(cardText(card, data)).toMatchObject({ title: 'Your profile', button: 'Save profile' });
  expect(lines(card)).toEqual(['Display name: Max → Maks', 'Initial: M → MK']);
  await saveCard(card, ctx(), set);
  expect(api.updateMyProfile).toHaveBeenCalledExactlyOnceWith(M, { display_name: 'Maks', initial: 'MK' });
  expect(refreshMe).toHaveBeenCalled();
});
