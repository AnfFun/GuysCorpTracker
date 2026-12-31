import { render } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { B, M, PVP, V, baseData, max } from '../test/fixtures';
import { NetDiagram } from './NetDiagram';

let data: AllData = baseData();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));

beforeEach(() => {
  data = baseData();
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 1000, amount_eur: 400, status: 'done', source: 'manual', platform: 'g2g', created_by: V });
  data.expenses.push(
    { id: 'x1', date: '2026-12-12', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: null, created_by: M },
    { id: 'x2', date: '2026-12-14', amount_eur: 10, kind: 'other', note: 'VPN', paid_by: B, payout_id: null, created_by: B },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 400, top: 0, left: 0, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});

test('the Total station shows the money on the platforms now, and an investment shows as + under its partner', () => {
  const { container } = render(<NetDiagram pulse={0} />);
  const texts = [...container.querySelectorAll('text')].map((t) => t.textContent);
  expect(texts).toContain('€400.00');
  // €400 less the €20 subscription is €380: 190 / 95 / 95, and Max gets his €20 back on his share.
  expect(texts).toEqual(expect.arrayContaining(['€190.00', '€115.00', '€95.00', '+ €10.00 invested']));
  expect(texts).not.toContain('+ €20.00 invested');
  expect(texts.some((t) => t?.includes('expenses'))).toBe(false);
});

test('with less on the platforms than the subscriptions waiting, a partner shows €0.00, not a minus', () => {
  data.deals = [];
  data.expenses = [{ id: 'x9', date: '2026-12-15', amount_eur: 6, kind: 'sub', note: 'WoW subscription', paid_by: B, payout_id: null, created_by: B }];
  const { container } = render(<NetDiagram pulse={0} />);
  const texts = [...container.querySelectorAll('text')].map((t) => t.textContent ?? '');
  expect(texts).toEqual(expect.arrayContaining(['€0.00', '€4.50']));
  expect(texts.some((t) => /^[−-]€/.test(t))).toBe(false);
});

const phone = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 330, height: 300, top: 0, left: 0, right: 330, bottom: 300, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

test.each([['a wide screen', () => {}], ['a phone', () => phone()]])('on %s the station shows the total and what each platform holds', (_, size) => {
  size();
  data.deals.push({ id: 'd2', bot_id: PVP, occurred_at: '2026-12-11T10:00:00Z', gold_qty: 100, amount_eur: 100, status: 'done', source: 'manual', platform: 'eldorado', created_by: V });
  const { container } = render(<NetDiagram pulse={0} />);
  const texts = [...container.querySelectorAll('text.hubt')].map((t) => t.textContent);
  expect(texts).toEqual(['Total', '€500.00', 'G2G €400.00', 'Eldorado €100.00']);
});

test('a platform with nothing on it still shows, at €0.00', () => {
  const { container } = render(<NetDiagram pulse={0} />);
  expect([...container.querySelectorAll('text.hubt')].map((t) => t.textContent)).toEqual(['Total', '€400.00', 'G2G €400.00', 'Eldorado €0.00']);
});

const cy = (c: Element) => Number(c.getAttribute('cy'));

test('on a phone the split runs top to bottom: bots, then the total, then the partners', () => {
  phone();
  const { container } = render(<NetDiagram pulse={0} />);
  const bots = [...container.querySelectorAll('circle.bdot')].map(cy);
  const hub = cy(container.querySelector('circle.hub')!);
  const partners = [...container.querySelectorAll('circle.tdot')].map(cy);
  expect(bots.length).toBe(2);
  expect(partners.length).toBe(3);
  bots.forEach((y) => expect(y).toBeLessThan(hub));
  partners.forEach((y) => expect(y).toBeGreaterThan(hub));
  // the partners sit side by side in one row
  expect(new Set(partners).size).toBe(1);
});

test('on a phone each partner branch ends exactly at its dot', () => {
  phone();
  const { container } = render(<NetDiagram pulse={0} />);
  const dots = [...container.querySelectorAll('circle.tdot')].map((c) => `${c.getAttribute('cx')},${c.getAttribute('cy')}`);
  const ends = [...container.querySelectorAll('path.br')].map((p) => {
    const n = p.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!;
    return `${n[n.length - 2]},${n[n.length - 1]}`;
  });
  expect(ends).toEqual(dots);
});
