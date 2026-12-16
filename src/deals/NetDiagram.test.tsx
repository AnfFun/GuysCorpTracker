import { render } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { M, PVP, V, baseData, max } from '../test/fixtures';
import { NetDiagram } from './NetDiagram';

let data: AllData = baseData();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload: vi.fn() }) }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: max }) }));

beforeEach(() => {
  data = baseData();
  data.deals.push({ id: 'd1', bot_id: PVP, occurred_at: '2026-12-10T10:00:00Z', gold_qty: 1000, amount_eur: 400, status: 'done', source: 'manual', created_by: V });
  data.expenses.push({ id: 'x1', date: '2026-12-12', amount_eur: 20, kind: 'sub', note: 'Bot subscription', paid_by: M, payout_id: null, created_by: M });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 400, top: 0, left: 0, right: 800, bottom: 400, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});

test('the G2G station shows the money on G2G now, and an investment shows as + under its partner', () => {
  const { container } = render(<NetDiagram pulse={0} />);
  const texts = [...container.querySelectorAll('text')].map((t) => t.textContent);
  expect(texts).toContain('€400.00');
  expect(texts).toContain('on G2G now');
  expect(texts).toContain('€100.00');
  expect(texts).toContain('+ €20.00 invested');
  expect(texts.some((t) => t?.includes('expenses'))).toBe(false);
});

test('on a phone, no partner branch runs past its dot into the label', () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 330, height: 300, top: 0, left: 0, right: 330, bottom: 300, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  const { container } = render(<NetDiagram pulse={0} />);
  const dots = [...container.querySelectorAll('circle.tdot')].map((c) => Number(c.getAttribute('cx')));
  const reach = [...container.querySelectorAll('path.br')].map((p) => Math.max(...[...p.getAttribute('d')!.matchAll(/[MHL](\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]))));
  expect(reach).toHaveLength(3);
  reach.forEach((x, i) => expect(x).toBeLessThanOrEqual(dots[i]));
});
