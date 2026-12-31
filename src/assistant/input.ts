import { addDays, kyivDateOf, weekStart } from '../lib/dates';
import { whereN } from '../lib/format';
import { DAY, STEP } from '../lib/schedule';
import type { Bot } from '../lib/types';
import type { Tool, ToolEnv } from './types';

/** Something wrong with what the model asked for. It goes back to the model, which then asks the person or tries again. */
export class Bad extends Error {}

/** A tool whose complaints about its input are answers, not exceptions. */
export const answering = (tool: Tool): Tool => (input, env) => {
  try {
    return tool(input, env);
  } catch (e) {
    if (e instanceof Bad) return { content: e.message, isError: true };
    throw e;
  }
};

export type Input = Record<string, unknown>;
export const fields = (input: unknown): Input => (input && typeof input === 'object' ? (input as Input) : {});

const given = (o: Input, k: string) => o[k] !== undefined && o[k] !== null && o[k] !== '';
export const missing = (o: Input, keys: string[]): string[] => keys.filter((k) => !given(o, k));

export const text = (o: Input, k: string): string | undefined => {
  if (!given(o, k)) return undefined;
  if (typeof o[k] !== 'string') throw new Bad(`${k} has to be text.`);
  return o[k];
};

export const oneOf = <T extends string>(o: Input, k: string, of: readonly T[]): T | undefined => {
  const v = text(o, k);
  if (v !== undefined && !of.includes(v as T)) throw new Bad(`${k} has to be one of: ${of.join(', ')}.`);
  return v as T | undefined;
};

export const above0 = (o: Input, k: string): number | undefined => {
  if (!given(o, k)) return undefined;
  const v = o[k];
  if (typeof v !== 'number' || !(v > 0) || !Number.isFinite(v)) throw new Bad(`${k} has to be a number above 0.`);
  return v;
};

const real = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && addDays(d, 0) === d;
const asDay = (v: unknown, k: string): string => {
  if (typeof v !== 'string' || !real(v)) throw new Bad(`${k} has to be a real date, YYYY-MM-DD.`);
  return v;
};
export const day = (o: Input, k: string): string | undefined => (given(o, k) ? asDay(o[k], k) : undefined);
export const dayList = (o: Input, k: string): string[] | undefined => {
  if (!given(o, k)) return undefined;
  if (!Array.isArray(o[k])) throw new Bad(`${k} has to be a list of dates.`);
  return [...new Set((o[k] as unknown[]).map((d) => asDay(d, k)))].sort();
};

/** HH:MM as minutes after midnight; 24:00 is the end of the day. */
export const time = (o: Input, k: string): number | undefined => {
  const v = text(o, k);
  if (v === undefined) return undefined;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v), min = m ? +m[1] * 60 + +m[2] : NaN;
  if (!(min <= DAY) || +m![2] > 59) throw new Bad(`${k} has to be a time, HH:MM.`);
  if (min % STEP) throw new Bad(`${k} has to be on the hour or half hour: the schedule goes by the half hour.`);
  return min;
};

/** The bot the site shows under this name. */
export const botBy = (name: string, bots: Bot[]): Bot | undefined => {
  const n = name.trim().toLowerCase();
  return bots.find((b) => whereN(b.name).toLowerCase() === n || b.name.toLowerCase() === n);
};

export const todayOf = (env: ToolEnv): string => kyivDateOf(new Date(env.now).toISOString());
/** The computer is booked for this week and the next. */
export const lastBookable = (env: ToolEnv): string => addDays(weekStart(todayOf(env)), 13);
/** Those of the days whose power schedule isn't out. */
export const powerUnknown = (days: string[], env: ToolEnv): string[] => days.filter((d) => !env.power?.days.includes(d));
