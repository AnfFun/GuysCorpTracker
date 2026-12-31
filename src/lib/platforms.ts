import type { Platform } from './types';

/** The marketplaces gold is sold on, in the order the site shows them. A new one also goes into Platform (types.ts)
 *  and into the platform checks of deals and payouts in the database. */
export const PLATFORMS: { id: Platform; name: string }[] = [
  { id: 'g2g', name: 'G2G' },
  { id: 'eldorado', name: 'Eldorado' },
];

/** A platform the site does not know yet (the database can be ahead of an open tab) shows by its id. */
export const platformName = (id: Platform): string => PLATFORMS.find((p) => p.id === id)?.name ?? id;

/** The same platforms for a Dropdown. */
export const PLATFORM_OPTIONS = PLATFORMS.map((p) => ({ value: p.id, label: p.name }));
