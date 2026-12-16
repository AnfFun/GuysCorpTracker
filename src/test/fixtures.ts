import type { AllData } from '../data/api';
import type { Profile } from '../lib/types';

export const V = '00000000-0000-4000-8000-000000000001';
export const M = '00000000-0000-4000-8000-000000000002';
export const B = '00000000-0000-4000-8000-000000000003';
export const PVP = '00000000-0000-4000-8000-0000000000b1';
export const PVE = '00000000-0000-4000-8000-0000000000b2';

export const vlad: Profile = { id: V, slug: 'vlad', display_name: 'Vlad', initial: 'V', tax_pct: null, is_owner: true };
export const max: Profile = { id: M, slug: 'max', display_name: 'Max', initial: 'M', tax_pct: 5, is_owner: false };
export const bogdan: Profile = { id: B, slug: 'bogdan', display_name: 'Bogdan', initial: 'B', tax_pct: null, is_owner: false };

export const baseData = (): AllData => ({
  profiles: [bogdan, max, vlad],
  lines: [{ id: 'line', name: 'WoWForever', is_live: true }],
  bots: [
    { id: PVP, line_id: 'line', name: 'Alliance-PvP-Europe', vm: 'Project_08122258', color: '#d63c47', archived_at: null, created_by: null },
    { id: PVE, line_id: 'line', name: 'Alliance-PvE-Europe', vm: 'Project_11120132', color: '#cfc7bd', archived_at: null, created_by: null },
  ],
  farm: [],
  deals: [],
  expenses: [],
  payouts: [],
  periods: [{ id: 'p1', starts_on: '2026-01-01', parts: { [V]: 50, [M]: 25, [B]: 25 } }],
});
