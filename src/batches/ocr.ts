// Reads two kinds of screenshots, prices in copper:
// - the AH's item view (the item name with its level and the list of lots): name, level, the buyout price of every lot;
// - a list of items the player has on sale (Auctionator's Cancelling tab): name, level and price of every row.
// Coins are found by colour and shape first, so each number's place says gold, silver or copper;
// the digits between them are read by example, and only the item name by Tesseract.
import type { PSM, Worker } from 'tesseract.js';

/** One digit as a small grey picture (GW x GH) plus its shape. */
export type Glyph = number[];
/** The digits of a lot's gold, silver and copper; null where there is no number. */
export type Groups = ((Glyph | null)[] | null)[];
/** A digit whose reading is known. */
export interface Example {
  d: string;
  v: Glyph;
}
export interface ReadLot {
  copper: number;
  /** Some digit was read without confidence: the player should look at the price. */
  doubtful: boolean;
  groups: Groups;
}
export interface ReadListed extends ReadLot {
  name: string;
  level: number | null;
}
export type Reading =
  | { kind: 'lots'; name: string; level: number | null; lots: ReadLot[] }
  | { kind: 'listed'; items: ReadListed[] };

interface Pixels { w: number; h: number; data: Uint8ClampedArray }
interface Box { x0: number; y0: number; x1: number; y1: number }
interface Shape { x0: number; y0: number; x1: number; y1: number; w: number; h: number; n: number; fill: number; cx: number; cy: number; inner: number }

const NONE = 0, WARM = 1, LIGHT = 2;
const GW = 8, GH = 12;

let workerPromise: Promise<Worker> | null = null;

/** The text reader. Its code and data (a few MB) are downloaded on first use and then kept by the browser. */
export function textReader(): Promise<Worker> {
  workerPromise ??= import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1)).catch((e) => {
    workerPromise = null; // offline: the next screenshot tries again
    throw e;
  });
  return workerPromise;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("the picture didn't open"));
    img.src = src;
  });
}

function pixels(img: HTMLImageElement): Pixels {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
}

// bg: the brightness of this pixel line's background (its median); the AH's rows are
// darker or lighter depending on the UI skin, so the digits are "light" relative to it
function classOf(r: number, g: number, b: number, bg: number): number {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn;
  if (mx >= 100 && sat >= 55 && r >= g && g > b) return WARM;         // gold / copper coin
  if (sat < 50 && mx >= Math.max(75, bg + 50)) return LIGHT;          // digits, silver coin, grey text
  return NONE;
}

function lineBackgrounds(P: Pixels): number[] {
  const out = new Array<number>(P.h);
  const vals = new Array<number>(P.w);
  for (let y = 0; y < P.h; y++) {
    for (let x = 0; x < P.w; x++) {
      const k = (y * P.w + x) * 4;
      vals[x] = Math.max(P.data[k], P.data[k + 1], P.data[k + 2]);
    }
    out[y] = median(vals);
  }
  return out;
}

// connected components (8-neighbour) of one pixel class
function components(P: Pixels, cls: Uint8Array, want: number): Shape[] {
  const { w, h } = P;
  const seen = new Uint8Array(w * h);
  const out: Shape[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || cls[i] !== want) continue;
    let minX = w, minY = h, maxX = 0, maxY = 0, n = 0, inner = 0;
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % w, y = (j - x) / w;
      n++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      let all = true; // every neighbour of the same class: an inside pixel (solid coins have many)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) { all = false; continue; }
          const k = ny * w + nx;
          if (cls[k] !== want) all = false;
          if (!seen[k] && cls[k] === want) { seen[k] = 1; stack.push(k); }
        }
      }
      if (all) inner++;
    }
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    out.push({ x0: minX, y0: minY, x1: maxX, y1: maxY, w: bw, h: bh, n, fill: n / (bw * bh),
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, inner: n ? inner / n : 0 });
  }
  return out;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

// crop a region, keep only "light" pixels (the digits), black on white, scaled up
function digitCanvas(P: Pixels, cls: Uint8Array, x0: number, y0: number, x1: number, y1: number, scale: number): HTMLCanvasElement {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, pad = 6;
  const c = document.createElement('canvas');
  c.width = (w + pad * 2) * scale;
  c.height = (h + pad * 2) * scale;
  const small = document.createElement('canvas');
  small.width = w + pad * 2;
  small.height = h + pad * 2;
  const sctx = small.getContext('2d')!;
  const img = sctx.createImageData(small.width, small.height);
  for (let i = 0; i < img.data.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = 255; }
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = y * P.w + x;
      if (x < 0 || y < 0 || x >= P.w || y >= P.h || cls[k] !== LIGHT) continue;
      const v = Math.max(P.data[k * 4], P.data[k * 4 + 1], P.data[k * 4 + 2]);
      const ink = Math.max(0, Math.min(255, 255 - (v - 55) * 2.4));
      const o = ((y - y0 + pad) * small.width + (x - x0 + pad)) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = ink;
    }
  }
  sctx.putImageData(img, 0, 0);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, c.width, c.height);
  // crisp black glyphs on white after the smooth upscale (Otsu threshold of this number)
  const big = ctx.getImageData(0, 0, c.width, c.height);
  const t = otsu(big.data);
  for (let i = 0; i < big.data.length; i += 4) {
    const v = big.data[i] <= t ? 0 : 255;
    big.data[i] = big.data[i + 1] = big.data[i + 2] = v;
  }
  ctx.putImageData(big, 0, 0);
  return c;
}

function otsu(d: Uint8ClampedArray): number {
  const hist = new Array<number>(256).fill(0);
  let n = 0;
  for (let i = 0; i < d.length; i += 4) { hist[d[i]]++; n++; }
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 170;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; t = i; }
  }
  return Math.min(t, 215);
}

// a number's region -> its digit glyphs (null when there is no ink)
function prepareNumber(P: Pixels, cls: Uint8Array, x0: number, y0: number, x1: number, y1: number): HTMLCanvasElement[] | null {
  if (x1 < x0) return null;
  let ink = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (cls[y * P.w + x] === LIGHT) ink++;
  if (ink < 3) return null;
  const scale = Math.max(3, Math.round(36 / (y1 - y0 + 1)));
  const c = digitCanvas(P, cls, x0, y0, x1, y1, scale);
  const glyphs = splitGlyphs(c);
  return glyphs.length ? glyphs : null;
}

// the binarised number canvas -> one padded canvas per digit (column gaps; a run too wide
// for one digit is cut evenly)
function splitGlyphs(c: HTMLCanvasElement): HTMLCanvasElement[] {
  const ctx = c.getContext('2d')!;
  const { width: W, height: H } = c;
  const d = ctx.getImageData(0, 0, W, H).data;
  const colInk = new Array<number>(W).fill(0);
  let top = H, bottom = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4] < 128) { colInk[x]++; if (y < top) top = y; if (y > bottom) bottom = y; }
    }
  }
  if (bottom < top) return [];
  const gh = bottom - top + 1;
  const runs: [number, number][] = [];
  let start: number | null = null;
  for (let x = 0; x <= W; x++) {
    const ink = x < W && colInk[x] > 0;
    if (ink && start === null) start = x;
    if (!ink && start !== null) { runs.push([start, x - 1]); start = null; }
  }
  const pieces: [number, number][] = [];
  for (const [a, b] of runs) {
    const rw = b - a + 1;
    if (rw < gh * 0.12 && pieces.length) { pieces[pieces.length - 1][1] = b; continue; } // a stray sliver
    const n = rw > gh * 0.85 ? Math.max(2, Math.round(rw / (gh * 0.58))) : 1;
    for (let i = 0; i < n; i++) pieces.push([Math.round(a + rw * i / n), Math.round(a + rw * (i + 1) / n) - 1]);
  }
  return pieces.map(([a, b]) => {
    const pad = Math.round(gh * 0.6);
    const g = document.createElement('canvas');
    g.width = b - a + 1 + pad * 2;
    g.height = gh + pad * 2;
    const gctx = g.getContext('2d')!;
    gctx.fillStyle = '#fff';
    gctx.fillRect(0, 0, g.width, g.height);
    gctx.drawImage(c, a, top, b - a + 1, gh, pad, pad, b - a + 1, gh);
    return g;
  });
}

// the columns x0..x1 of the digits that end right before `right` (gap rule: a blank
// stretch wider than `gap` ends the number)
function digitSpan(cls: Uint8Array, P: Pixels, right: number, y0: number, y1: number, gap: number, limit: number): { x0: number; x1: number } | null {
  let x = right, last: number | null = null, blank = 0;
  while (x >= limit) {
    let any = false;
    for (let y = y0; y <= y1 && !any; y++) if (cls[y * P.w + x] === LIGHT) any = true;
    if (any) { if (last === null) last = x; blank = 0; }
    else if (last !== null) { blank++; if (blank > gap) break; }
    else if (right - x > gap * 2.5) break; // nothing near the coin
    x--;
  }
  if (last === null) return null;
  return { x0: x + blank + 1, x1: last };
}

/** Green, blue or purple, as item names are. */
function isName({ data }: Pixels, k: number): boolean {
  const r = data[k * 4], g = data[k * 4 + 1], b = data[k * 4 + 2];
  if (Math.max(r, g, b) < 90) return false;
  return (g > r + 35 && g > b + 35) || (b > r + 35 && b > g - 10) || (r > g + 35 && b > g + 35);
}

/** The item name in the band of coloured text above the lots. */
async function readName(P: Pixels, bottom: number): Promise<{ name: string; level: number | null }> {
  const { w } = P;
  const rows: number[] = [];
  for (let y = 0; y < bottom; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) if (isName(P, y * w + x)) n++;
    rows.push(n);
  }
  type Band = { y0: number; y1: number; sum: number };
  let best: Band | null = null, cur: Band | null = null;
  for (let y = 0; y < rows.length; y++) {
    if (rows[y] >= 2) {
      if (!cur) cur = { y0: y, y1: y, sum: 0 };
      cur.y1 = y; cur.sum += rows[y];
    } else if (cur) {
      if (!best || cur.sum > best.sum) best = cur;
      cur = null;
    }
  }
  if (cur && (!best || cur.sum > best.sum)) best = cur;
  if (!best) return { name: '', level: null };
  const box = coloured(P, best.y0, best.y1, w);
  return box ? readText(P, { ...box, y0: best.y0, y1: best.y1 }) : { name: '', level: null };
}

/** The box around the coloured text of some lines, left of `right`. */
function coloured(P: Pixels, y0: number, y1: number, right: number): Box | null {
  const box = { x0: P.w, y0: P.h, x1: -1, y1: -1 };
  let n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < right; x++) {
      if (!isName(P, y * P.w + x)) continue;
      n++;
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
    }
  }
  return n >= 20 ? box : null;
}

/** One line of an item name, "Bonecaster's Belt of the Channeler (50)". */
async function readText(P: Pixels, { x0, y0, x1, y1 }: Box): Promise<{ name: string; level: number | null }> {
  const { data } = P;
  const pad = 4, scale = Math.max(2, Math.round(48 / (y1 - y0 + 1)));
  const cw = x1 - x0 + 1 + pad * 2, ch = y1 - y0 + 1 + pad * 2;
  const small = document.createElement('canvas');
  small.width = cw; small.height = ch;
  const sctx = small.getContext('2d')!;
  const img = sctx.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const sx = x0 - pad + x, sy = y0 - pad + y;
      let v = 255;
      if (sx >= 0 && sy >= 0 && sx < P.w && sy < P.h) {
        const k = sy * P.w + sx;
        const mx = Math.max(data[k * 4], data[k * 4 + 1], data[k * 4 + 2]);
        v = Math.max(0, Math.min(255, 255 - (mx - 50) * 1.5));
      }
      const o = (y * cw + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  const c = document.createElement('canvas');
  c.width = cw * scale; c.height = ch * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, c.width, c.height);
  const wk = await textReader();
  await wk.setParameters({
    tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'-() 0123456789",
    tessedit_pageseg_mode: '7' as PSM,
  });
  // a data URL, not the canvas: Tesseract would turn that into a blob, which a covered window holds back for a second
  const { data: res } = await wk.recognize(c.toDataURL());
  const text = (res.text || '').replace(/\s+/g, ' ').trim();
  const m = text.match(/^(.*?)\s*\(\s*(\d{1,2})\s*\)?\s*$/) || text.match(/^(.*?)\s*\(\s*(\d{1,2})/);
  let name = m ? m[1] : text;
  name = name.replace(/\s+'/g, "'").trim();
  // junk read from the item's icon in front of the name ("CY) Mercurial ...")
  const words = name.split(' ');
  while (words.length > 1 && !/^[A-Z][a-z']/.test(words[0])) words.shift();
  name = words.join(' ');
  return { name, level: m ? parseInt(m[2], 10) : null };
}

function glyphVector(g: HTMLCanvasElement): Glyph | null {
  const ctx = g.getContext('2d')!;
  const W = g.width, H = g.height;
  const d = ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d[(y * W + x) * 4] < 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const c = document.createElement('canvas');
  c.width = GW; c.height = GH;
  const cctx = c.getContext('2d')!;
  cctx.fillStyle = '#fff';
  cctx.fillRect(0, 0, GW, GH);
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(g, x0, y0, bw, bh, 0, 0, GW, GH);
  const px = cctx.getImageData(0, 0, GW, GH).data;
  const v: number[] = [];
  for (let i = 0; i < GW * GH; i++) v.push(Math.round((1 - px[i * 4] / 255) * 100) / 100);
  v.push(Math.round((bw / bh) * 3 * 100) / 100); // shape: "1" is narrow
  return v;
}

function dist(a: Glyph, b: Glyph): number {
  let s = 0;
  const last = a.length - 1;
  for (let i = 0; i < last; i++) { const t = a[i] - b[i]; s += t * t; }
  const t = a[last] - b[last];
  return s + t * t * 4; // the width counts more: stretched to the grid, a "1" looks like any digit
}

/** The nearest example's digit, and whether it can be trusted: an example close by, and no other digit nearly as close. */
function readGlyph(v: Glyph | null, examples: Example[]): { d: string; sure: boolean } {
  if (!v) return { d: '?', sure: false };
  // "1" is the only narrow digit (width / height 0.31-0.36 in the samples, all others 0.40+)
  if (v[v.length - 1] / 3 < 0.37) return { d: '1', sure: true };
  const best: Record<string, number> = {};
  for (const t of examples) {
    const x = dist(v, t.v);
    if (best[t.d] === undefined || x < best[t.d]) best[t.d] = x;
  }
  const ranked = Object.entries(best).sort((a, b) => a[1] - b[1]);
  if (!ranked.length) return { d: '?', sure: false };
  const margin = ranked.length > 1 ? ranked[1][1] - ranked[0][1] : 99;
  return { d: ranked[0][0], sure: ranked[0][1] <= 4.5 && margin >= 2 };
}

/** One lot's price from its digits. */
export function readPrice(groups: Groups, examples: Example[]): { copper: number; doubtful: boolean } {
  let doubtful = false;
  const [g, s, c] = groups.map((vs) => {
    if (!vs) return 0;
    const read = vs.map((v) => readGlyph(v, examples));
    const text = read.map((x) => x.d).join('');
    if (read.some((x) => !x.sure)) doubtful = true;
    if (/^\d+$/.test(text)) return parseInt(text, 10);
    doubtful = true;
    return 0;
  });
  return { copper: g * 10000 + s * 100 + c, doubtful: doubtful || s > 99 || c > 99 };
}

/** The digits a price shows in its three places ('' = no coin there). */
export function priceDigits(copper: number): string[] {
  const g = Math.floor(copper / 10000), s = Math.floor(copper / 100) % 100, c = copper % 100;
  return g > 0 ? [String(g), String(s), String(c)] : s > 0 ? ['', String(s), String(c)] : ['', '', String(c)];
}

/** Examples from a screenshot whose prices are known (the samples, and every batch the player confirmed). */
export function examplesFrom(lots: Groups[], prices: number[]): Example[] {
  const out: Example[] = [];
  lots.forEach((groups, i) => {
    if (prices[i] === undefined) return;
    const want = priceDigits(prices[i]);
    groups.forEach((vs, k) => {
      if (!vs || vs.length !== want[k].length) return;
      vs.forEach((v, j) => { if (v) out.push({ d: want[k][j], v }); });
    });
  });
  return out;
}

/** Finds the lots and cuts out their digits, without reading them. `top` is where the item name's area ends. */
export async function findLots(src: string): Promise<{ P: Pixels; lots: Groups[]; top: number; names: (Box | null)[] }> {
  const P = pixels(await loadImage(src));
  const cls = new Uint8Array(P.w * P.h);
  const bgs = lineBackgrounds(P);
  for (let i = 0; i < P.w * P.h; i++) cls[i] = classOf(P.data[i * 4], P.data[i * 4 + 1], P.data[i * 4 + 2], bgs[Math.floor(i / P.w)]);

  // coins: warm blobs of coin shape
  const warm = components(P, cls, WARM).filter(c => c.n >= 12 && c.w >= 4 && c.h >= 4
    && c.w / c.h > 0.6 && c.w / c.h < 1.6 && c.fill > 0.45);
  // gold and copper coins look alike on some UI skins (a copper coin can be mostly
  // yellow), so they are told apart by place: every price ends with its copper coin and
  // prices are right-aligned, so the copper coins stand in one column
  if (!warm.length) throw new Error('no prices found (no coins) — is this the AH item view?');
  const coinW = median(warm.map(c => c.w)), coinH = median(warm.map(c => c.h));
  const sized = (c: Shape) => c.w > coinW * 0.6 && c.w < coinW * 1.5 && c.h > coinH * 0.6 && c.h < coinH * 1.5;

  // the buyout column: the rightmost of the big groups of coins in one column. The gold coins of
  // equal-width prices also line up, and so may the bid column; a stray coin elsewhere on the
  // screen can make either of them a little bigger than the copper one
  const cand = warm.filter(sized);
  const columns = cand.map(c => cand.filter(o => Math.abs(o.cx - c.cx) <= coinW * 0.7));
  const most = Math.max(...columns.map(g => g.length));
  const middle = (g: Shape[]) => median(g.map(o => o.cx));
  const right = Math.max(...columns.filter(g => g.length >= most * 0.8).map(middle));
  // of the groups around that column, the fullest one
  const column = columns.filter(g => Math.abs(middle(g) - right) <= coinW).reduce((a, b) => (b.length > a.length ? b : a));
  const golds = cand.filter(c => !column.includes(c));
  column.sort((a, b) => a.cy - b.cy);
  // drop duplicates (one coin split into two blobs)
  const rowsCoins: Shape[] = [];
  for (const c of column) {
    if (rowsCoins.length && Math.abs(rowsCoins[rowsCoins.length - 1].cy - c.cy) < coinH * 0.6) continue;
    rowsCoins.push(c);
  }

  // silver coins: light blobs of coin shape and size, solid
  const lights = components(P, cls, LIGHT).filter(c => sized(c) && c.fill > 0.5 && c.inner > 0.3
    && c.w / c.h > 0.7 && c.w / c.h < 1.4);

  const gap = Math.max(2, Math.round(coinW * 0.6));
  const lots: Groups[] = [];
  const names: (Box | null)[] = [];
  const pitch = Math.min(coinH * 2, ...rowsCoins.slice(1).map((c, i) => c.cy - rowsCoins[i].cy));
  for (const cu of rowsCoins) {
    const y0 = Math.max(0, Math.round(cu.y0 - coinH * 0.25)), y1 = Math.min(P.h - 1, Math.round(cu.y1 + coinH * 0.25));
    const inRow = (c: Shape) => Math.abs(c.cy - cu.cy) < coinH * 0.6 && c.x1 < cu.x0 && cu.x0 - c.x1 < coinW * 9;
    const silver = lights.filter(inRow).sort((a, b) => b.x1 - a.x1)[0] || null;
    const gold = golds.filter(c => inRow(c) && sized(c) && (!silver || (c.x1 < silver.x0 && silver.x0 - c.x1 < coinW * 4))).sort((a, b) => b.x1 - a.x1)[0] || null;
    // the copper digits sit between the silver coin (or the gold coin / row start) and the copper coin
    const leftLimit = Math.max(0, Math.round(cu.x0 - coinW * 12));
    const cSpan = digitSpan(cls, P, cu.x0 - 1, y0, y1, gap, silver ? silver.x1 + 1 : (gold ? gold.x1 + 1 : leftLimit));
    const sSpan = silver ? digitSpan(cls, P, silver.x0 - 1, y0, y1, gap, gold ? gold.x1 + 1 : leftLimit) : null;
    const gSpan = gold ? digitSpan(cls, P, gold.x0 - 1, y0, y1, gap, leftLimit) : null;
    const digits = (sp: { x0: number; x1: number } | null) => {
      const g = sp ? prepareNumber(P, cls, sp.x0, y0, sp.x1, y1) : null;
      return g && g.map(glyphVector);
    };
    lots.push([digits(gSpan), digits(sSpan), digits(cSpan)]);
    const half = Math.floor(pitch / 2) - 1;
    names.push(coloured(P, Math.max(0, Math.round(cu.cy) - half), Math.min(P.h - 1, Math.round(cu.cy) + half), (gSpan ?? sSpan ?? cSpan)?.x0 ?? cu.x0));
  }
  return { P, lots, top: Math.max(0, rowsCoins[0].y0 - Math.round(coinH * 1.5)), names };
}

export async function readShot(src: string, examples: Example[]): Promise<Reading> {
  const { P, lots, top, names } = await findLots(src);
  const read = lots.map((groups) => ({ groups, ...readPrice(groups, examples) }));
  // In a list of items on sale every row has its own name; in the item view the rows are only prices.
  if (names.filter(Boolean).length * 2 > names.length) {
    const items: ReadListed[] = [];
    for (const [i, box] of names.entries()) items.push({ ...read[i], ...(box ? await readText(P, box) : { name: '', level: null }) });
    return { kind: 'listed', items: items.filter((r) => r.name || r.copper) }; // neither: a stray coin, not a row
  }
  return { kind: 'lots', ...(await readName(P, top)), lots: read };
}
