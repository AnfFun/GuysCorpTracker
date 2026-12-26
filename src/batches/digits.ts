// The examples the price digits are read by: from the sample screenshots, and from every batch the player confirmed.
import { examplesFrom, findLots, type Example, type Groups } from './ocr';

const BUILTIN = 'ahbh.builtin.v4'; // bump when SAMPLES change
const LEARNED = 'ahbh.learned.v1';
const PER_DIGIT = 40;

const url = import.meta.glob<string>('./samples/*.png', { eager: true, query: '?url', import: 'default' });
/** The prices the sample screenshots really show. */
const SAMPLES: Record<string, number[]> = {
  s1: [25000, 27999, 27999],
  s2: [39800, 39800, 48400, 48400],
  s3: [39999, 39999, 39999],
  s4: [27063, 27063, 29096, 32596],
  s5: [35700, 35700, 35700],
  s6: [26500, 26998, 26999, 27000], // another UI skin
  s7: [11999, 11999, 19900, 19999], // has 1s
};

const stored = (key: string): Example[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') ?? [];
  } catch {
    return [];
  }
};

let builtin: Promise<Example[]> | null = null;
async function readSamples(): Promise<Example[]> {
  const kept = stored(BUILTIN);
  if (kept.length) return kept;
  const out: Example[] = [];
  for (const [name, prices] of Object.entries(SAMPLES)) out.push(...examplesFrom((await findLots(url[`./samples/${name}.png`])).lots, prices));
  localStorage.setItem(BUILTIN, JSON.stringify(out));
  return out;
}

export async function examples(): Promise<Example[]> {
  builtin ??= readSamples().catch((e) => {
    builtin = null; // offline: the next screenshot tries again
    throw e;
  });
  return [...(await builtin), ...stored(LEARNED)];
}

/** Confirmed prices teach the reader. The newest examples of each digit are kept. */
export function learn(lots: Groups[], prices: number[]): void {
  const count: Record<string, number> = {};
  const all = [...stored(LEARNED), ...examplesFrom(lots, prices)].reverse();
  const kept = all.filter(({ d }) => (count[d] = (count[d] ?? 0) + 1) <= PER_DIGIT).reverse();
  try {
    localStorage.setItem(LEARNED, JSON.stringify(kept));
  } catch { /* storage is full: the reader stays as good as it was */ }
}
