import { beforeEach, expect, test } from 'vitest';
import {
  addBatch, addListed, aroundRange, bought, closingRange, draftLot, emptyDraft, fitSell, groupListed, loadState, messageFor, named, newOrder, nextCopy, orderOf, postpone, repostRows,
  saveState, spread, startBuying, totals, withOrder, withPercents, withRepost, written, type Copy, type Order, type State,
} from './model';
import { goldSum, lotPrice, parsePrice, sellPrice } from './money';
import { thingFor } from './words';

beforeEach(() => localStorage.clear());

const g = (gold: number) => Math.round(gold * 10000);
const fresh = (amount = 600): State => ({ ...loadState(), orders: [{ ...newOrder(amount), id: 'o' }], currentId: 'o' });
const draftOf = (s: State, name: string, lots: number[], sell?: number) => ({
  ...named(emptyDraft(s), name), level: '58', lots: lots.map((c) => draftLot(c)), ...(sell ? { sell, sellTyped: true } : {}),
});

test('prices are read the way they are typed, and shown the way the AH does', () => {
  expect(['2g 70s 63c', '2 70 63', '2.7063', '2,5', '70s'].map(parsePrice)).toEqual([27063, 27063, 27063, 25000, 7000]);
  expect(['', 'abc', '2x', '1 2 3 4'].map(parsePrice)).toEqual([NaN, NaN, NaN, NaN]);
  expect([lotPrice(27063), lotPrice(9900), goldSum(311000), goldSum(120000), sellPrice(334900), sellPrice(330000)]).toEqual(['2g 70s 63c', '99s 0c', '31.1g', '12g', '33g 49s', '33g']);
});

test('an item gets the word a buyer would use, whatever its suffix says', () => {
  expect(["Master's Leggings of the Eagle", "Adventurer's Bandana of the Bandit", "Bonecaster's Belt of the Channeler", 'Oddity of the Ring'].map(thingFor)).toEqual(['leggings', 'helms', 'belts', 'items']);
});

test('the first message explains the order, later ones add up what was sold and spent', () => {
  let s = fresh();
  const first = messageFor(s, draftOf(s, 'Leggings', [g(2.5), g(3)], g(30.5)));
  expect(first).toContain('650-660g in total');
  expect(first).toMatch(/1 - buy .* leggings and .* them under 30(g 50s|\.5g) each/);
  expect(first).toMatch(/5\.5g and receive 61g$/);
  s = addBatch(s, draftOf(s, 'Leggings', [g(2.5), g(3)], g(30.5)));
  const second = messageFor(s, draftOf(s, 'Belt', [g(2)], g(30)));
  expect(second).toMatch(/^2 - /);
  expect(second).toMatch(/otal will be 91g/);
  expect(second).toContain('7.5g');
  expect(aroundRange(s, orderOf(s))).toEqual({ lo: 650, hi: 660, fixed: true });
});

test('the batch that covers the order overpays it by no more than the cap', () => {
  const s = fresh(100);
  expect(closingRange(s, [g(2), g(2)])).toBeNull(); // two lots can't bring 100g
  const lots = [g(2), g(2), g(2), g(2)];
  expect(closingRange(s, lots)).toEqual({ lo: g(27), hi: g(28.25), over: false });
  for (let i = 0; i < 50; i++) {
    const d = fitSell(s, draftOf(s, 'Belt', lots), true);
    const sent = totals(orderOf(s), { lots, sell: d.sell }).sent;
    expect(sent).toBeGreaterThanOrEqual(g(100));
    expect(sent).toBeLessThanOrEqual(g(105));
  }
  expect(messageFor(s, fitSell(s, draftOf(s, 'Belt', lots)))).toMatch(/buy(ing)? (them|everything|it all)/);
  const small = fresh(5);
  expect(closingRange(small, lots)).toMatchObject({ lo: g(3.25), hi: g(4.5) });
  expect(closingRange(fresh(1), lots)).toMatchObject({ lo: g(3), over: false });
});

test('a typed price stays, a random one stays within the limits', () => {
  const s = fresh();
  const d = draftOf(s, 'Belt', [g(2)], g(50));
  expect(fitSell(s, d).sell).toBe(g(50));
  const again = fitSell(s, d, true).sell;
  expect(again).toBeGreaterThanOrEqual(g(28));
  expect(again).toBeLessThanOrEqual(g(34.99));
  expect(again % 100).toBe(0);
});

test('the same item is never bought twice in a row when others can go between', () => {
  const copies = (name: string, n: number, b: number): Copy[] => Array.from({ length: n }, (_, k) => ({ b, k, name, sell: 1, done: false }));
  for (let i = 0; i < 100; i++) {
    const q = spread([...copies('A', 4, 0), ...copies('B', 2, 1), ...copies('C', 2, 2)]);
    expect(q).toHaveLength(8);
    expect(q.some((x, k) => k > 0 && x.name === q[k - 1].name)).toBe(false);
  }
});

test('"later" sends the copy to the end and keeps what was bought', () => {
  let s = fresh();
  s = addBatch(s, draftOf(s, 'A Belt', [g(2), g(2)], g(30)));
  s = addBatch(s, draftOf(s, 'B Boots', [g(2), g(2)], g(31)));
  const b = bought(startBuying(orderOf(s)));
  const cur = nextCopy(b)!, after = postpone(b);
  expect(after.queue[0]).toEqual(b.queue[0]);
  expect(after.queue[after.queue.length - 1]).toEqual(cur);
  expect(after.queue).toHaveLength(4);
});

test('bought items are reposted a random percent above the price they were bought at, or at a typed one', () => {
  let s = fresh();
  s = addBatch(s, draftOf(s, 'Belt', [g(2), g(2)], g(30)));
  s = addBatch(s, draftOf(s, 'Belt', [g(2)], g(33)));
  let o: Order = { ...orderOf(s), buy: startBuying(orderOf(s)) };
  expect(repostRows(o)).toEqual([]);
  o = withPercents({ ...o, buy: bought(o.buy!) }, s.settings);
  const [row] = repostRows(o);
  expect(row).toMatchObject({ name: 'Belt', bought: 1, copies: 3, cost: g(31), lowest: g(30), highest: g(33), posted: 0 });
  expect(row.price).toBeGreaterThanOrEqual(g(33.17));
  expect(row.price).toBeLessThanOrEqual(g(34.1));
  expect(withPercents(o, s.settings)).toBe(o); // the price stays the same afterwards
  expect(repostRows({ ...o, buy: withRepost(o.buy!, row.key, { price: g(40) }) })[0].price).toBe(g(40));
});

test('orders come back after a reload, also ones saved by the old local helper', () => {
  const s = addBatch(fresh(), draftOf(fresh(), 'Belt', [g(2)], g(30)));
  saveState(s);
  expect(loadState()).toEqual(s);
  localStorage.setItem('ahbh.state.v1', JSON.stringify({ settings: { minSell: 20, maxSell: 25 }, orders: [{ ...newOrder(300), id: 'x', buy: { queue: [], started: 1 } }], currentId: 'x' }));
  expect(loadState()).toMatchObject({ settings: { minSell: 20, overpayCap: 5, repostMax: 10 }, orders: [{ buy: { repost: {} } }], lists: { region: ['EU', 'US'] } });
  localStorage.setItem('ahbh.state.v1', '{broken');
  expect(loadState().orders).toHaveLength(1);
  expect(withOrder(s, { amount: 5 }).orders[0].amount).toBe(5);
});

const seen = (name: string, gold: number, n: number, doubtful = false) =>
  Array.from({ length: n }, () => ({ name, level: null, copper: g(gold), doubtful, groups: [null, null, null] }));

test('a list of items on sale is put together by item and price, without what the batches have already', () => {
  let s = fresh();
  s = addBatch(s, draftOf(s, 'Superior Belt of the Whale', [g(0.1), g(0.1), g(0.1)], g(33.88)));
  s = addBatch(s, draftOf(s, 'Fortified Boots of Spirit', [g(0.1)], g(30.16)));
  const rows = groupListed([
    ...seen('Magiskull Cuffs', 34.75, 3), ...seen('Magiskuil Cuffs', 34.75, 1, true), ...seen('Magiskull Cuffs', 30, 1),
    ...seen('Superior Belt of the Whale', 33.88, 3), ...seen('Fortified Boots of Spirit', 30.16, 4),
  ], orderOf(s));
  expect(rows.map(({ on, name, count, price, known, doubt }) => ({ on, name, count, price, known, doubt }))).toEqual([
    { on: true, name: 'Magiskull Cuffs', count: 4, price: g(34.75), known: 0, doubt: true },
    { on: true, name: 'Magiskull Cuffs', count: 1, price: g(30), known: 0, doubt: false },
    { on: false, name: 'Superior Belt of the Whale', count: 3, price: g(33.88), known: 3, doubt: false },
    { on: true, name: 'Fortified Boots of Spirit', count: 3, price: g(30.16), known: 1, doubt: false },
  ]);
});

test('listed items count towards the order for free, and leave the messages numbered by batch', () => {
  let s = addListed(fresh(500), [{ name: 'Magiskull Cuffs', level: '', count: 6, price: g(34.75) }]);
  expect(totals(orderOf(s))).toMatchObject({ pay: 0, get: g(208.5), sent: g(208.5), lots: 6 });
  expect(written(orderOf(s))).toEqual([]);
  // 208.5g are on sale already; the other 291.5g cost the buyer about 9% on top.
  expect(aroundRange(s, orderOf(s))).toEqual({ lo: 520, hi: 530, fixed: false });
  const first = messageFor(s, draftOf(s, 'Superior Belt', [g(0.1), g(0.1)], g(33)));
  expect(first).toContain('520-530g in total');
  expect(first).toMatch(/\n1 - buy/);
  expect(first).toMatch(/otal will be 274\.5g, .*0\.2g/);
  s = addBatch(s, draftOf(s, 'Superior Belt', [g(0.1), g(0.1)], g(33)));
  expect(messageFor(s, draftOf(s, 'Boots', [g(1)], g(30)))).toMatch(/^2 - /);
});

test('listed items are bought back in the same random order and reposted', () => {
  let s = addListed(fresh(), [{ name: 'Cuffs', level: '', count: 3, price: g(34.75) }]);
  s = addBatch(s, draftOf(s, 'Belt', [g(1), g(1), g(1)], g(30)));
  const o = orderOf(s), buy = startBuying(o);
  expect(buy.queue).toHaveLength(6);
  expect(buy.queue.some((x, i) => i > 0 && x.name === buy.queue[i - 1].name)).toBe(false);
  expect(buy.queue.filter((x) => x.name === 'Cuffs').map((x) => x.sell)).toEqual([g(34.75), g(34.75), g(34.75)]);
  const all = { ...buy, queue: buy.queue.map((x) => ({ ...x, done: true })) };
  expect(repostRows({ ...o, buy: all }).find((r) => r.name === 'Cuffs')).toMatchObject({ bought: 3, cost: g(34.75) });
});
