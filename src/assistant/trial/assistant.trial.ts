import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { requestOf } from '../../../worker/index';
import { env, world } from '../../test/assistant';
import { bogdan, max, vlad } from '../../test/fixtures';
import { contextLine, converse } from '../loop';
import { runTool } from '../run';
import { weekMessage, weekSummary } from '../week';
import type { Card, Table } from '../types';
import { BOTS, NOW, PAGES, PHRASES, SHOTS, STAGE2, type Case } from './cases';

vi.mock('../../lib/supabase', () => ({ supabase: {} }));

type Param = Anthropic.Beta.BetaMessageParam;
const DIR = '.superpowers/assistant-trial', PEOPLE = { vlad, max, bogdan };
/** Dollars for a million tokens of Claude Sonnet 5.6: new, written to the cache, read from it, answered. */
const PRICE = { input_tokens: 2, cache_creation_input_tokens: 2.5, cache_read_input_tokens: 0.1, output_tokens: 10 };
const client = new Anthropic();
const lines: string[] = [];
let spent = 0, messages = 0, right = 0;

const picture = (path: string) => ({
  type: 'image' as const, source: { type: 'base64' as const, media_type: /\.jpe?g$/.test(path) ? ('image/jpeg' as const) : ('image/png' as const), data: readFileSync(path).toString('base64') },
});

async function play({ who = 'max', say, shot }: Pick<Case, 'who' | 'say' | 'shot'>) {
  const me = PEOPLE[who], cards: Card[] = [];
  let history: Param[] = [], text = '', cost = 0, tables: Table[] = [];
  const began = Date.now();
  for (const [i, words] of say.entries()) {
    tables = [];
    history.push({ role: 'user', content: [
      { type: 'text', text: contextLine({ now: NOW, me, page: '/deals', bots: BOTS, events: cards.filter((c) => c.state === 'open').map((c) => `${c.id} not pressed`) }) },
      ...(shot && i === 0 ? [picture(shot)] : []), { type: 'text', text: words },
    ] });
    const { stop } = await converse(history, {
      send: async (m) => {
        const answer = await client.beta.messages.stream(requestOf(m)).finalMessage();
        for (const [k, dollars] of Object.entries(PRICE)) cost += ((answer.usage[k as keyof typeof PRICE] ?? 0) * dollars) / 1e6;
        text = answer.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n') || text;
        return answer;
      },
      run: async (name, input) => {
        const a = runTool(name, input, env({ me, cards }));
        if (a.replaces) Object.assign(cards.find((c) => c.id === a.replaces)!, { state: 'replaced' });
        if (a.card) { cards.push(a.card); tables = []; }
        if (a.table) tables.push(a.table);
        return a;
      },
      onMessages: (m) => { history = [...m]; }, onTool: () => {},
    });
    if (stop !== 'done') text = `[${stop}] ${text}`;
  }
  spent += cost;
  messages += say.length;
  return { cards: cards.filter((c) => c.state === 'open'), text, tables, seconds: (Date.now() - began) / 1000, cost };
}

const check = (c: Case) => test.concurrent(c.id, async () => {
  const r = await play({ ...c, ...(c.shot && { shot: `${DIR}/shots/${c.shot}` }) }), wrong = c.want(r.cards, r.text, r.tables);
  if (!wrong) right++;
  lines.push(`## ${wrong ? 'WRONG' : 'right'} ${c.id} (${r.seconds.toFixed(1)} s, $${r.cost.toFixed(4)})\n\n${c.say.join(' / ')}\n\n> ${r.text.replace(/\n/g, '\n> ')}\n${wrong ? `\n${wrong}\n` : ''}`);
  expect(wrong).toBeNull();
});

describe('phrases', () => PHRASES.forEach(check));
describe('stage 2', () => STAGE2.forEach(check));
describe('drawn screenshots', () => SHOTS.forEach(check));
/** The site speaks first, on a Monday with two deals behind it and after a week without any. */
const WEEKS = [{ id: 'week-deals', today: '2027-01-04', has: /35[.,]5/ }, { id: 'week-empty', today: '2026-12-31', has: /жодн|нуль|нічого|без|0/i }];
describe('last week', () => WEEKS.forEach((w) => test.concurrent(w.id, async () => {
  const tools: string[] = [];
  let text = '';
  await converse([{ role: 'user', content: [
    { type: 'text', text: contextLine({ now: Date.parse(`${w.today}T08:00:00Z`), me: max, page: '/dashboard', bots: BOTS, events: [] }) },
    { type: 'text', text: weekMessage(weekSummary(world(), max, w.today).facts) },
  ] }], {
    send: async (m) => {
      const answer = await client.beta.messages.stream(requestOf(m)).finalMessage();
      text = answer.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n') || text;
      return answer;
    },
    run: async (name) => { tools.push(name); return { content: 'Not needed.' }; }, onMessages: () => {}, onTool: () => {},
  });
  const wrong = tools.length ? `it called ${tools}` : text.length > 520 ? `${text.length} characters` : !/підсумок/i.test(text) ? 'it does not say what this is' : !w.has.test(text) ? `the answer lacks ${w.has}` : null;
  if (!wrong) right++;
  lines.push(`## ${wrong ? 'WRONG' : 'right'} ${w.id}\n\n> ${text.replace(/\n/g, '\n> ')}\n${wrong ? `\n${wrong}\n` : ''}`);
  expect(wrong).toBeNull();
})));
const HERE = PAGES.filter((c) => existsSync(`${DIR}/shots/${c.shot}`));
describe.runIf(HERE.length)('real pages', () => HERE.forEach(check));
// Nobody but Max knows what is right for these: they are only answered, for him to read.
const REAL = `${DIR}/shots/real`;
describe.runIf(existsSync(REAL))('real screenshots', () => {
  for (const f of existsSync(REAL) ? readdirSync(REAL).filter((x) => /\.(png|jpe?g)$/i.test(x)) : []) test.concurrent(f, async () => {
    const r = await play({ who: 'vlad', say: ['додай'], shot: `${REAL}/${f}` });
    lines.push(`## look ${f} ($${r.cost.toFixed(4)})\n\n> ${r.text.replace(/\n/g, '\n> ')}\n\n${r.cards.map((c) => JSON.stringify(c.action)).join('\n')}\n`);
  });
});

afterAll(() => {
  const total = `${right} of ${PHRASES.length + STAGE2.length + WEEKS.length + SHOTS.length + HERE.length} right, $${(spent / Math.max(1, messages)).toFixed(4)} a message, $${spent.toFixed(2)} in all`;
  writeFileSync(`${DIR}/last-run.md`, `# ${total}\n\n${lines.sort().join('\n')}`);
  console.log(`${total}\nAnswers: ${DIR}/last-run.md`);
});
