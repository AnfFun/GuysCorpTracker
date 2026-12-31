import { beforeEach, expect, test, vi } from 'vitest';
import { B, M, PVE, V, baseData, max } from '../test/fixtures';
import { botProblem, profileProblem, retireBot, sharesProblem, storeBot, storeProfile, storeShares } from './settingsActions';

const api = vi.hoisted(() => ({ addBot: vi.fn(), archiveBot: vi.fn(), unarchiveBot: vi.fn(), deleteBot: vi.fn(), setShares: vi.fn(), updateMyProfile: vi.fn() }));
vi.mock('../data/api', () => api);
const ctx = { reload: vi.fn(), show: vi.fn() };
beforeEach(() => {
  for (const f of [...Object.values(api), ctx.reload, ctx.show]) f.mockReset();
  api.addBot.mockResolvedValue({ id: 'new', name: 'Horde-PvP-Europe' });
});

test('a bot needs a name and a line', () => {
  expect(botProblem({ name: ' ', vm: '' }, baseData())).toBe('Enter the server and faction.');
  expect(botProblem({ name: 'Horde-PvP-Europe', vm: '' }, { ...baseData(), lines: [] })).toBe('There is no line to add the bot to.');
  expect(botProblem({ name: 'Horde-PvP-Europe', vm: '' }, baseData())).toBeNull();
});

test('a bot is added with the next colour and archived with its deals, and both can be undone', async () => {
  await storeBot({ name: ' Horde-PvP-Europe ', vm: ' ' }, baseData(), ctx);
  expect(api.addBot).toHaveBeenCalledWith({ line_id: 'line', name: 'Horde-PvP-Europe', vm: null, color: '#8f8197' });
  expect(ctx.show.mock.calls[0][0]).toBe('Horde-PvP-Europe added');
  await ctx.show.mock.calls[0][1]();
  expect(api.deleteBot).toHaveBeenCalledWith('new');
  await retireBot(baseData().bots[1], ctx);
  expect(api.archiveBot).toHaveBeenCalledWith(PVE);
  expect(ctx.show.mock.calls[1][0]).toBe('Alliance-PvE-Europe archived. Its deals stay.');
  await ctx.show.mock.calls[1][1]();
  expect(api.unarchiveBot).toHaveBeenCalledWith(PVE);
});

test('shares have to be exactly 100%, to hundredths', () => {
  const of = (v: number, m: number, b: number) => sharesProblem({ [V]: v, [M]: m, [B]: b });
  expect(of(50, 25, 25)).toBeNull();
  expect(of(33.33, 33.33, 33.34)).toBeNull();
  expect(of(40, 30, 20)).toBe('Total: 90% (must be 100%)');
  expect(of(33.333, 33.333, 33.334)).toBe('Use at most two decimals, like 33.33');
  expect(of(110, -10, 0)).toBe("A share can't be below zero.");
  expect(of(50, 50, NaN)).toBe('Total: 100% (must be 100%)');
});

test('shares are saved together and say from when', async () => {
  await storeShares({ [V]: 40, [M]: 30, [B]: 30 }, ctx);
  expect(api.setShares).toHaveBeenCalledWith([{ profile_id: V, pct: 40 }, { profile_id: M, pct: 30 }, { profile_id: B, pct: 30 }]);
  expect(ctx.show).toHaveBeenCalledWith('Shares saved. They apply from today.');
});

test('a profile has a name and an initial of one or two letters, and only one’s own is saved', async () => {
  expect(profileProblem({ name: '', initial: 'M' })).toBe('Enter a display name.');
  expect(profileProblem({ name: 'Max', initial: ' ' })).toBe('Enter an initial.');
  expect(profileProblem({ name: 'Max', initial: 'MAX' })).toBe('An initial is one or two letters.');
  const refreshMe = vi.fn();
  await storeProfile({ name: ' Maks ', initial: 'mk' }, max, { ...ctx, refreshMe });
  expect(api.updateMyProfile).toHaveBeenCalledWith(M, { display_name: 'Maks', initial: 'MK' });
  expect(refreshMe).toHaveBeenCalled();
  expect(ctx.reload).toHaveBeenCalled();
  expect(ctx.show).toHaveBeenCalledWith('Profile saved');
});
