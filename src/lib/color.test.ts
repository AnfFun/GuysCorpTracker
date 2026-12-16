import { expect, test } from 'vitest';
import { inkOn } from './color';

test('light bot colours get dark text', () => {
  expect(inkOn('#cfc7bd')).toBe('#170f10');
  expect(inkOn('#9aa36d')).toBe('#170f10');
});

test('the red bot colour gets white text, which reads better on it', () => {
  expect(inkOn('#d63c47')).toBe('#ffffff');
});
