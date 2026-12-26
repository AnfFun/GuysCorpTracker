import { expect, test } from 'vitest';
import { eur, fileSize, goldParts, parseNum, whereN } from './format';

test('parseNum reads commas, spaces and thousands separators', () => {
  expect(parseNum('10,5')).toBe(10.5);
  expect(parseNum('1 380.5')).toBe(1380.5);
  expect(parseNum('1,234.5')).toBe(1234.5);
  expect(Number.isNaN(parseNum('abc'))).toBe(true);
  expect(Number.isNaN(parseNum(''))).toBe(true);
});

test('goldParts splits gold into g, s and c', () => {
  expect(goldParts(1380.1783)).toEqual({ sign: '', g: 1380, s: 17, c: 83 });
  expect(goldParts(-0.5).sign).toBe('−');
});

test('eur formats euros with an optional plus sign', () => {
  expect(eur(17.8)).toBe('€17.80');
  expect(eur(7.8, true)).toBe('+€7.80');
  expect(eur(0.004)).toBe('€0.00');
  expect(eur(-10)).toBe('-€10.00');
});

test('fileSize picks the unit', () => {
  expect([fileSize(300), fileSize(2048), fileSize(12.4 * 1024 ** 2)]).toEqual(['300 B', '2 KB', '12.4 MB']);
});

test('whereN shows region-type-faction', () => {
  expect(whereN('Alliance-PvP-Europe')).toBe('EU-PVP-Alliance');
  expect(whereN('Horde-PvE-America')).toBe('US-PVE-Horde');
  expect(whereN('Custom name')).toBe('Custom name');
});
