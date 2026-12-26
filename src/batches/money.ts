// Prices here are whole copper: 1g = 100s = 10 000c.

const split = (copper: number) => {
  const c = Math.round(copper);
  return { g: Math.floor(c / 10000), s: Math.floor(c / 100) % 100, c: c % 100 };
};

/** 2g 70s 63c */
export function lotPrice(copper: number): string {
  const m = split(copper);
  return m.g ? `${m.g}g ${m.s}s ${m.c}c` : m.s ? `${m.s}s ${m.c}c` : `${m.c}c`;
}

/** 8.08g, 12g, 31.1g */
export const goldSum = (copper: number): string => `${(Math.round(copper / 100) / 100).toFixed(2).replace(/\.?0+$/, '')}g`;

/** 33g 49s */
export function sellPrice(copper: number): string {
  const m = split(copper);
  return m.s ? `${m.g}g ${m.s}s` : `${m.g}g`;
}

export const postPrice = (copper: number): string => (copper >= 10000 && copper % 100 === 0 ? sellPrice(copper) : lotPrice(copper));

/** Reads "2g 70s 63c", "2 70 63", "2.7063" and "2,5" as copper. NaN when it isn't a price. */
export function parsePrice(text: string): number {
  const t = text.trim().toLowerCase().replace(',', '.');
  if (/[gsc]/.test(t)) {
    const parts = [...t.matchAll(/(\d+(?:\.\d+)?)\s*([gsc])/g)];
    if (!parts.length) return NaN;
    return Math.round(parts.reduce((sum, [, n, u]) => sum + parseFloat(n) * (u === 'g' ? 10000 : u === 's' ? 100 : 1), 0));
  }
  const parts = t.split(/\s+/).filter(Boolean);
  if (!parts.length || !parts.every((p) => /^\d*\.?\d+$|^\d+\.$/.test(p))) return NaN;
  if (parts.length === 1) return Math.round(parseFloat(t) * 10000);
  if (parts.length > 3) return NaN;
  const [g, s, c = '0'] = parts;
  return parseInt(g, 10) * 10000 + parseInt(s, 10) * 100 + parseInt(c, 10);
}
