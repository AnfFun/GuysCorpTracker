import { kyivAt } from '../lib/dates';
import { DAY, STEP, type Times } from '../lib/schedule';

/** The shared computer's queue in the hourly power cuts of Volynoblenergo. Queues are drawn up anew every 1 October:
 *  look it up then by the address on energy.volyn.ua. The address itself stays out of the code, which is public. */
const QUEUE = '2.2';

/** Two open projects that read the schedule Volynoblenergo publishes as a picture, every 10 and every 30 minutes.
 *  Volynoblenergo's own site can't be read from a browser. */
const KOLY = 'https://vkardin.github.io/koly/v1/regions/volyn.json';
const OUTAGE = `https://api.outage.in.ua/v1/schedules?region=volynska-oblast&queue=${QUEUE}`;

/** The schedule on the operator's site, for people. */
export const POWER_PAGE = 'https://energy.volyn.ua/spozhyvacham/perervy-u-elektropostachanni/hrafik-vidkliuchen/';

export interface Power {
  /** When the computer has no electricity, soonest first. */
  cuts: Times[];
  /** The Kyiv days the schedule is out for: today, and by the evening usually tomorrow. */
  days: string[];
  /** When Volynoblenergo last changed it. */
  updatedAt: string;
  /** Nobody has managed to check it lately. */
  stale: boolean;
}

/** Cuts of one day after another, in minutes from midnight; cuts that touch over midnight become one. */
const join = (days: { date: string; cuts: [from: number, to: number][] }[]): Times[] => {
  const all: Times[] = [];
  for (const { date, cuts } of days) for (const [from, to] of cuts) {
    const starts_at = kyivAt(date, from), ends_at = kyivAt(date, to), last = all.at(-1);
    if (last?.ends_at === starts_at) last.ends_at = ends_at;
    else all.push({ starts_at, ends_at });
  }
  return all;
};

const min = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
const LATE = 90 * 60000;

/* eslint-disable @typescript-eslint/no-explicit-any -- other people's JSON: a wrong shape throws, and the other source is used */
const readKoly = (j: any, now: number): Power => {
  const days = j.days.filter((d: any) => d.groups[QUEUE])
    .map((d: any) => ({ date: d.date, cuts: d.groups[QUEUE].map((c: any) => [min(c.from), min(c.to)]) }));
  return {
    cuts: join(days), days: days.map((d: any) => d.date), updatedAt: j.updatedAt,
    stale: !['ok', 'no_schedules'].includes(j.status) || now - Date.parse(j.fetchedAt) > LATE,
  };
};

/** A day here is 48 half hours: 1 there is power, 2 there is none, 0 not known. */
const readOutage = ([r]: any): Power => {
  const days = Object.keys(r.days).sort().filter((d) => /[12]/.test(r.days[d][QUEUE])).map((date) => ({
    date, cuts: [...r.days[date][QUEUE].matchAll(/2+/g)].map((m): [number, number] => [m.index * STEP, Math.min(DAY, (m.index + m[0].length) * STEP)]),
  }));
  return { cuts: join(days), days: days.map((d) => d.date), updatedAt: r.updated_at, stale: r.status !== 'fresh' };
};
/* eslint-enable */

const get = async (url: string): Promise<unknown> => {
  const r = await fetch(url, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${url}`);
  return r.json();
};

/** The power cuts from whichever source is up to date; of two such, the one with the later version of the schedule. */
export async function loadPower(now = Date.now()): Promise<Power> {
  const got = await Promise.allSettled([get(KOLY).then((j) => readKoly(j, now)), get(OUTAGE).then(readOutage)]);
  const ok = got.flatMap((g) => (g.status === 'fulfilled' ? [g.value] : []));
  if (!ok.length) throw new Error("Couldn't load the power cuts.");
  return ok.sort((a, b) => +a.stale - +b.stale || Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
}
