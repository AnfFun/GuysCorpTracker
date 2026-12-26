const nsp = (v: string) => v.replace(/ /g, ' ');

/** Reads "10,5", "1 380.5" and "1,234.5" the way a person typed them. NaN when it isn't a number. */
export const parseNum = (s: string): number => {
  let t = String(s).replace(/[\s  ]/g, '');
  t = t.includes('.') ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : NaN;
};

/** 1g = 100s = 10 000c. */
export const goldParts = (x: number): { sign: '' | '−'; g: number; s: number; c: number } => {
  const c = Math.round(Math.abs(x) * 1e4);
  return { sign: x < 0 && c ? '−' : '', g: Math.floor(c / 1e4), s: Math.floor((c % 1e4) / 100), c: c % 100 };
};

const ef = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', currencyDisplay: 'narrowSymbol' });
const nf0 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });

export const eur = (x: number, signed = false): string =>
  (signed && x >= 0.005 ? '+' : '') + nsp(ef.format(Math.abs(x) < 0.005 ? 0 : x));

export const eurParts = (x: number) => ef.formatToParts(x).map((p) => ({ type: p.type, value: nsp(p.value) }));
export const int = (x: number): string => nsp(nf0.format(x));
export const one = (x: number): string => nsp(nf1.format(x));

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dm = (date: string): string => +date.slice(8, 10) + ' ' + MON[+date.slice(5, 7) - 1];
export const dmy = (date: string): string => dm(date) + ' ' + date.slice(0, 4);

export const rel = (date: string, today: string): string => {
  if (date === today) return 'today';
  const [y, m, d] = today.split('-').map(Number);
  const yday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  return date === yday ? 'yesterday' : dm(date);
};

const REG: Record<string, string> = { Europe: 'EU', EU: 'EU', America: 'US', US: 'US', NA: 'US' };

/** "Alliance-PvP-Europe" → "EU-PVP-Alliance". Other names stay as they are. */
export const whereN = (name: string): string => {
  const a = String(name).split('-');
  return a.length === 3 ? `${REG[a[2]] || a[2]}-${a[1].toUpperCase()}-${a[0]}` : String(name);
};

/** "Alliance-PvP-Europe" → "Alliance PvP". */
export const shortN = (name: string): string => {
  const a = String(name).split('-');
  return a.length > 1 ? a.slice(0, 2).join(' ') : String(name).slice(0, 14);
};

export const plural = (n: number, forms: [string, string]): string => (Math.abs(n) === 1 ? forms[0] : forms[1]);

/** 1 KB is 1024 bytes, as file managers count. */
export const fileSize = (bytes: number): string =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${int(bytes / 1024)} KB` : `${one(bytes / 1024 ** 2)} MB`;
