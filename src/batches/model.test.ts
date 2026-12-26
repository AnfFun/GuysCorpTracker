import { beforeEach, expect, test } from 'vitest';
import {
  addBatch, aroundRange, bought, closingRange, draftLot, emptyDraft, fitSell, loadState, messageFor, named, newOrder, nextCopy, orderOf, postpone, repostRows,
  saveState, spread, startBuying, totals, withOrder, withPercents, withRepost, type Copy, type Order, type State,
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
