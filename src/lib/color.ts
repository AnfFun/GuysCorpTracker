const DARK = '#170f10';
const WHITE = '#ffffff';

/** WCAG relative luminance of a #rrggbb colour. */
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Dark or white text, whichever reads better on the given background colour. */
export const inkOn = (bg: string): string => {
  const l = luminance(bg);
  return contrast(l, luminance(DARK)) >= contrast(l, 1) ? DARK : WHITE;
};
