// The orders, their batches and the two lists that follow (buying back, reposting). Everything is kept in this browser.
// Money is in copper, except the settings and an order's amount, which are in gold.
import { goldSum, sellPrice } from './money';
import type { Groups, ReadListed } from './ocr';
import { newWording, thingFor, type Wording } from './words';

/** In the order names are written: region, ruleset, faction. */
export const META = ['region', 'ruleset', 'faction'] as const;
export type Meta = (typeof META)[number];

export interface Batch {
  name: string;
  level: string;
  thing: string;
  lots: number[];
  sell: number;
  message: string;
  at: number;
  /** The buyer had these on the AH already: they spend nothing on them (`lots` are zeros) and get no message. */
  listed?: boolean;
}
/** One copy to buy back: lot `k` of batch `b`. */
export interface Copy {
  b: number;
  k: number;
  name: string;
  sell: number;
  done: boolean;
}
/** How an item is reposted: `pct` above the buyer's price, or the player's own `price`. */
export interface Repost {
  pct: number | null;
  price: number | null;
  posted: number;
}
export interface Buying {
  queue: Copy[];
  started: number;
  repost: Record<string, Repost>;
}
export interface Order extends Record<Meta, string> {
  id: string;
  created: number;
  amount: number;
  /** The "around X-Y g in total" of the first message; set once that message is written. */
  aroundLo: number | null;
  aroundHi: number | null;
  batches: Batch[];
  buy: Buying | null;
}
export interface Settings {
  minSell: number;
  maxSell: number;
  overpayCap: number;
  repostMin: number;
  repostMax: number;
}
export interface State {
  settings: Settings;
  orders: Order[];
  currentId: string;
  lists: Record<Meta, string[]>;
}

const KEY = 'ahbh.state.v1';
const SETTINGS: Settings = { minSell: 28, maxSell: 34.99, overpayCap: 5, repostMin: 7, repostMax: 10 };
const LISTS: Record<Meta, string[]> = { ruleset: ['Normal', 'Hardcore'], region: ['EU', 'US'], faction: ['Alliance', 'Horde'] };

export function newOrder(amount: number, meta: Record<Meta, string> = { ruleset: '', region: '', faction: '' }): Order {
  return { id: Date.now().toString(36), created: Date.now(), amount, aroundLo: null, aroundHi: null, batches: [], buy: null, ...meta };
}

export function loadState(): State {
  let s: Partial<State> | null = null;
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch { /* unreadable: starts anew below */ }
  const orders = s?.orders?.length ? s.orders : [newOrder(600)];
  return {
    settings: { ...SETTINGS, ...s?.settings },
    orders: orders.map((o) => ({ ...o, buy: o.buy && { ...o.buy, repost: o.buy.repost ?? {} } })),
    currentId: s?.currentId ?? orders[0].id,
    lists: { ...LISTS, ...s?.lists },
  };
}
export const saveState = (s: State): void => localStorage.setItem(KEY, JSON.stringify(s));
export const isStateKey = (key: string | null): boolean => key === KEY;

export const orderOf = (s: State): Order => s.orders.find((o) => o.id === s.currentId) ?? s.orders[0];
export const withOrder = (s: State, change: Partial<Order>): State => {
  const id = orderOf(s).id;
  return { ...s, orders: s.orders.map((o) => (o.id === id ? { ...o, ...change } : o)) };
};

/** The batches the buyer was written about. */
export const written = (o: Order): Batch[] => o.batches.filter((b) => !b.listed);

const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
type Sold = Pick<Batch, 'lots' | 'sell'>;
export const paid = (b: Sold): number => sum(b.lots);
export const received = (b: Sold): number => b.sell * b.lots.length;

/** What the buyer spends and sells for in all; the difference is the gold sent to them. */
export function totals(o: Order, extra?: Sold) {
  const list: Sold[] = extra ? [...o.batches, extra] : o.batches;
  const pay = sum(list.map(paid)), get = sum(list.map(received));
  return { pay, get, sent: get - pay, lots: sum(list.map((b) => b.lots.length)), goal: o.amount * 10000 };
}

/** The part of the sales the buyer spends on the lots: as in every batch so far, 9% until there are 100g of history. */
export function spendShare(s: State): number {
  const all = s.orders.flatMap(written);
  const get = sum(all.map(received));
  return get < 1_000_000 ? 0.09 : Math.min(0.2, Math.max(0.04, sum(all.map(paid)) / get));
}

/** "around X-Y g in total" = the order's gold plus what the buyer spends on the lots (nothing on what they had listed); 10g wide, or 2% of a big order. */
export function aroundRange(s: State, o: Order): { lo: number; hi: number; fixed: boolean } {
  if (written(o).length && o.aroundLo !== null && o.aroundHi !== null) return { lo: o.aroundLo, hi: o.aroundHi, fixed: true };
  const listed = sum(o.batches.filter((b) => b.listed).map(received)) / 10000;
  const total = listed + Math.max(0, o.amount - listed) / (1 - spendShare(s));
  const width = Math.max(10, Math.round((o.amount * 0.02) / 10) * 10);
  const lo = Math.round((total - width / 2) / 10) * 10;
  return { lo, hi: lo + width, fixed: false };
}

/** Roughly how many batches the order takes: this one, then the rest in batches of the usual size (115g until there are 3). */
function batchesText(s: State, o: Order, firstGet: number): string {
  const all = s.orders.flatMap(written);
  const usual = all.length >= 3 ? sum(all.map(received)) / all.length : 1_150_000;
  const r = aroundRange(s, o);
  const x = 1 + Math.max(0, ((r.lo + r.hi) / 2) * 10000 - totals(o).get - firstGet) / usual;
  const lo = Math.max(1, Math.floor(x)), hi = Math.max(lo, Math.ceil(x));
  return lo === hi ? `about ${lo} batch${lo === 1 ? '' : 'es'}` : `about ${lo}-${hi} batches`;
}

// ---------------------------------------------------------------- the next batch

/** A lot in the form. `raw` is what was typed when it isn't a price. */
export interface DraftLot {
  id: number;
  copper: number;
  raw: string;
  doubt: boolean;
}
export interface Draft {
  name: string;
  level: string;
  thing: string;
  thingTyped: boolean;
  lots: DraftLot[];
  sell: number;
  /** The player typed the price: it stays as it is. */
  sellTyped: boolean;
  wording: Wording;
  /** The player's own text; null while the message writes itself. */
  message: string | null;
}

let lotId = 0;
export const draftLot = (copper = NaN, doubt = false): DraftLot => ({ id: ++lotId, copper, raw: '', doubt });

const isPrice = (c: number): boolean => Number.isFinite(c) && c > 0;
export const draftLots = (d: Draft): number[] => d.lots.map((l) => l.copper).filter(isPrice);
export const allLotsRead = (d: Draft): boolean => d.lots.every((l) => isPrice(l.copper));

/** A random whole-silver price in the range, not a round gold and not the one before. */
function pickIn(lo: number, hi: number, avoid?: number): number {
  const a = Math.round(lo / 100), b = Math.round(hi / 100);
  let v = a * 100;
  for (let i = 0; i < 10; i++) {
    v = (a + Math.floor(Math.random() * (b - a + 1))) * 100;
    if (v !== avoid && v % 10000 !== 0) break;
  }
  return v;
}
const sellRange = ({ minSell: a, maxSell: b }: Settings) => ({ lo: Math.round(Math.min(a, b) * 100) * 100, hi: Math.round(Math.max(a, b) * 100) * 100 });

/** The price range for the batch that covers the order: it overpays by at most the cap. Null when this batch can't cover it.
 *  `over`: even the lowest sensible price (1g above the dearest lot) overpays more than that. */
export function closingRange(s: State, lots: number[]): { lo: number; hi: number; over: boolean } | null {
  const t = totals(orderOf(s)), n = lots.length;
  if (!n || t.sent >= t.goal) return null;
  const top = sellRange(s.settings).hi;
  const need = t.goal - t.sent + sum(lots); // lots x price must reach this
  if (n * top < need) return null;
  const floor = Math.ceil((Math.max(...lots) + 10000) / 100) * 100;
  const lo = Math.max(Math.ceil(need / n / 100) * 100, floor);
  const hi = Math.min(Math.floor((need + s.settings.overpayCap * 10000) / n / 100) * 100, top);
  return hi >= lo ? { lo, hi, over: false } : { lo, hi: lo, over: true };
}

/** Keeps the price fitting after the lots, the order or the limits changed. `again` picks another one in any case. */
export function fitSell(s: State, d: Draft, again = false): Draft {
  if (d.sellTyped && !again) return d;
  const r = closingRange(s, draftLots(d)) ?? sellRange(s.settings);
  if (!again && d.sell >= r.lo && d.sell <= r.hi) return d;
  return { ...d, sell: pickIn(r.lo, r.hi, d.sell), sellTyped: false };
}

export function emptyDraft(s: State, lastSell?: number): Draft {
  const { lo, hi } = sellRange(s.settings);
  return { name: '', level: '', thing: '', thingTyped: false, lots: [], sell: pickIn(lo, hi, lastSell), sellTyped: false, wording: newWording(), message: null };
}
export const named = (d: Draft, name: string): Draft => ({ ...d, name, thing: d.thingTyped ? d.thing : thingFor(name) });

export function messageFor(s: State, d: Draft): string {
  const lots = draftLots(d);
  if (d.message !== null || !lots.length) return d.message ?? '';
  const o = orderOf(s), w = d.wording, b = { lots, sell: d.sell };
  const n = written(o).length + 1, before = totals(o), after = totals(o, b);
  const lines: string[] = [];
  // The first message explains how it goes, then gives the batch.
  if (n === 1) {
    const r = aroundRange(s, o);
    lines.push(w.intro.replace('{lo}', String(r.lo)).replace('{hi}', String(r.hi)).replace('{batches}', batchesText(s, o, received(b))), w.cover, w.ask, '');
  }
  lines.push(
    `${n} - ${w.verb} ${d.thing.trim() || 'items'} and ${w.put} ${w.priceStyle === 'dec' ? goldSum(d.sell) : sellPrice(d.sell)} each`,
    `${w.pay} ${goldSum(paid(b))} and receive ${goldSum(received(b))}`,
  );
  if (before.get > 0) lines.push(`${w.total} ${goldSum(after.get)}, ${w.spent.replace('{pay}', goldSum(after.pay))}`);
  if (before.sent < before.goal && after.sent >= after.goal) lines.push(w.done);
  return lines.join('\n');
}

/** Adds the batch as its message says it. The buying list is made anew afterwards. */
export function addBatch(s: State, d: Draft): State {
  const o = orderOf(s), r = aroundRange(s, o);
  const batch: Batch = {
    name: d.name.trim(), level: d.level.trim(), thing: d.thing.trim() || 'items', lots: draftLots(d), sell: d.sell, message: messageFor(s, d), at: Date.now(),
  };
  return withOrder(s, { batches: [...o.batches, batch], aroundLo: r.lo, aroundHi: r.hi, buy: null });
}

// ---------------------------------------------------------------- items the buyer has listed already

/** One item in the form: `count` copies at `price`. */
export interface ListedRow {
  id: number;
  on: boolean;
  name: string;
  level: string;
  count: number;
  price: number;
  /** What was typed as the price. */
  raw: string;
  doubt: boolean;
  /** Copies on the screenshot that the order's batches have already. */
  known: number;
  /** The digits of every copy's price, for learning. */
  groups: Groups[];
}

export const listedRow = (): ListedRow => ({ id: ++lotId, on: true, name: '', level: '', count: 1, price: NaN, raw: '', doubt: false, known: 0, groups: [] });

/** How many letters differ, for names read with a slip or two. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const alike = (a: string, b: string): boolean => distance(a.trim().toLowerCase(), b.trim().toLowerCase()) <= 2;

/** The rows of a screenshot as items: equal ones together, and those the batches have already left out. */
export function groupListed(read: ReadListed[], o: Order): ListedRow[] {
  const groups: ReadListed[][] = [];
  for (const r of read) {
    const same = groups.find(([x]) => x.copper === r.copper && alike(x.name, r.name));
    if (same) same.push(r);
    else groups.push([r]);
  }
  return groups.map((g) => {
    const names = g.map((r) => r.name);
    const name = names.reduce((best, n) => (names.filter((x) => x === n).length > names.filter((x) => x === best).length ? n : best));
    const inBatches = sum(o.batches.filter((b) => b.sell === g[0].copper && alike(b.name, name)).map((b) => b.lots.length));
    const left = g.length - inBatches;
    return {
      ...listedRow(), on: left > 0, name, level: String(g.find((r) => r.level !== null)?.level ?? ''), count: left > 0 ? left : g.length,
      price: g[0].copper || NaN, doubt: g.some((r) => r.doubtful), known: Math.min(inBatches, g.length), groups: g.map((r) => r.groups),
    };
  });
}

export function addListed(s: State, rows: Pick<ListedRow, 'name' | 'level' | 'count' | 'price'>[]): State {
  const batches = rows.map((r): Batch => ({
    name: r.name.trim(), level: r.level, thing: thingFor(r.name), lots: Array<number>(r.count).fill(0), sell: r.price, message: '', at: Date.now(), listed: true,
  }));
  return withOrder(s, { batches: [...orderOf(s).batches, ...batches], buy: null });
}

// ---------------------------------------------------------------- buying back

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const same = (x: Copy): string => x.name.trim().toLowerCase();

/** A random order without the same item twice in a row, or with as few repeats as possible. `prev` is the copy bought just before. */
export function spread(copies: Copy[], prev?: Copy): Copy[] {
  const groups = new Map<string, Copy[]>();
  for (const x of shuffled(copies)) groups.set(same(x), [...(groups.get(same(x)) ?? []), x]);
  const size = (k: string) => groups.get(k)!.length;
  const out: Copy[] = [];
  let last = prev && same(prev);
  for (let left = copies.length - 1; left >= 0; left--) { // left = copies still to place after this one
    const all = [...groups.keys()].filter(size);
    const free = all.filter((k) => k !== last);
    // After k the others must still fit without repeats.
    const fits = free.filter((k) => all.every((n) => (n === k ? size(n) - 1 <= Math.floor(left / 2) : size(n) <= Math.ceil(left / 2))));
    let key: string;
    if (fits.length) {
      let r = Math.random() * sum(fits.map(size));
      key = fits.find((k) => (r -= size(k)) < 0) ?? fits[0];
    } else {
      key = (free.length ? free : all).reduce((m, k) => (size(k) > size(m) ? k : m));
    }
    out.push(groups.get(key)!.pop()!);
    last = key;
  }
  return out;
}

export const nextCopy = (b: Buying): Copy | undefined => b.queue.find((x) => !x.done);
const parts = (b: Buying): [Copy[], Copy[]] => [b.queue.filter((x) => x.done), b.queue.filter((x) => !x.done)];

export function startBuying(o: Order): Buying {
  const queue = o.batches.flatMap((x, b) => x.lots.map((_, k): Copy => ({ b, k, name: x.name, sell: x.sell, done: false })));
  return { queue: spread(queue), started: Date.now(), repost: {} };
}
export function reshuffle(b: Buying): Buying {
  const [done, rest] = parts(b);
  return { ...b, queue: [...done, ...spread(rest, done[done.length - 1])] };
}
/** The current copy goes to the end; the others keep their order unless that puts the same items together. */
export function postpone(b: Buying): Buying {
  const [done, [cur, ...rest]] = parts(b);
  if (!cur) return b;
  const prev = done[done.length - 1];
  const repeats = (a: Copy[]) => a.filter((x, i) => i > 0 && same(x) === same(a[i - 1])).length;
  let best: Copy[] = [], fewest = Infinity;
  for (let i = 0; i < 60 && fewest > 0; i++) {
    const order = [...(i ? spread(rest, prev) : rest), cur];
    const n = repeats(prev ? [prev, ...order] : order);
    if (n < fewest) [best, fewest] = [order, n];
  }
  return { ...b, queue: [...done, ...best] };
}
export function bought(b: Buying): Buying {
  const cur = nextCopy(b);
  return { ...b, queue: b.queue.map((x) => (x === cur ? { ...x, done: true } : x)) };
}

// ---------------------------------------------------------------- reposting

const itemKey = (b: Batch): string => `${b.name}|${b.level || ''}`;

export interface RepostRow {
  key: string;
  name: string;
  level: string;
  /** Copies bought back so far, out of `copies`. */
  bought: number;
  copies: number;
  /** What a copy cost: the buyer's price, the average when batches of one item had different ones. */
  cost: number;
  lowest: number;
  highest: number;
  price: number;
  posted: number;
}

/** The items bought back, each with one price to post it at. */
export function repostRows(o: Order): RepostRow[] {
  if (!o.buy) return [];
  const { queue, repost } = o.buy;
  return [...new Set(o.batches.map(itemKey))].flatMap((key) => {
    const mine = o.batches.filter((b) => itemKey(b) === key);
    const n = queue.filter((x) => x.done && o.batches[x.b] && itemKey(o.batches[x.b]) === key).length;
    if (!n) return [];
    const costs = mine.flatMap((b) => b.lots.map(() => b.sell));
    const cost = sum(costs) / costs.length, kept = repost[key];
    const unit = cost >= 10000 ? 100 : 1; // whole silver from 1g up
    return [{
      key, name: mine[0].name, level: mine[0].level, bought: n, copies: costs.length, cost, lowest: Math.min(...costs), highest: Math.max(...costs),
      price: kept?.price ?? Math.round((cost * (1 + (kept?.pct ?? 0) / 100)) / unit) * unit, posted: kept?.posted ?? 0,
    }];
  });
}

const NEW: Repost = { pct: null, price: null, posted: 0 };
export const withRepost = (b: Buying, key: string, change: Partial<Repost>): Buying =>
  ({ ...b, repost: { ...b.repost, [key]: { ...NEW, ...b.repost[key], ...change } } });

/** Gives every item bought back its random percent, and a new one when it no longer fits the limits. */
export function withPercents(o: Order, { repostMin: a, repostMax: b }: Settings): Order {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  let buy = o.buy;
  for (const { key } of repostRows(o)) {
    const pct = buy!.repost[key]?.pct ?? null;
    if (pct === null || pct < lo || pct > hi) buy = withRepost(buy!, key, { pct: Math.round((lo + Math.random() * (hi - lo)) * 100) / 100 });
  }
  return buy === o.buy ? o : { ...o, buy };
}
