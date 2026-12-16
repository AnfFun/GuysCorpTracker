import type { Profile } from './types';

const ORDER = { vlad: 0, max: 1, bogdan: 2 } as const;

/** Partners in the fixed order the site shows them: Vlad, Max, Bogdan. */
export const ordered = (profiles: Profile[]): Profile[] => [...profiles].sort((a, b) => ORDER[a.slug] - ORDER[b.slug]);

export const initialOf = (profiles: Profile[], id: string | null | undefined): string =>
  profiles.find((p) => p.id === id)?.initial ?? '?';

export const nameOf = (profiles: Profile[], id: string | null | undefined): string =>
  profiles.find((p) => p.id === id)?.display_name ?? 'Unknown';
