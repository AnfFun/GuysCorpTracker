import type Anthropic from '@anthropic-ai/sdk';
import { expect, test, vi } from 'vitest';
import { NOW } from '../test/assistant';
import { max, vlad } from '../test/fixtures';
import { MAX_STEPS, contextLine, converse } from './loop';
import type { ToolAnswer } from './types';

type Msg = Anthropic.Beta.BetaMessage;
type Param = Anthropic.Beta.BetaMessageParam;
const reply = (stop_reason: string, content: object[], usage = { input_tokens: 10, cache_read_input_tokens: 100, cache_creation_input_tokens: 5, output_tokens: 7 }) =>
  ({ role: 'assistant', stop_reason, content, usage }) as unknown as Msg;
const call = (id: string, name = 'list_deals', input = {}) => ({ type: 'tool_use', id, name, input });
const text = (t: string) => ({ type: 'text', text: t });
const hello: Param[] = [{ role: 'user', content: 'hi' }];

const talk = (replies: (Msg | Error)[], run: (name: string, input: unknown) => Promise<ToolAnswer> = async (n) => ({ content: `${n} ok` }), from = hello) => {
  const seen: Param[][] = [], kept: Param[][] = [], tools: string[] = [];
  const send = vi.fn(async (m: Param[]) => { seen.push(structuredClone(m)); const r = replies.shift(); if (!r) throw new Error('nothing left to say'); if (r instanceof Error) throw r; return r; });
  const spy = vi.fn(run);
  return { seen, kept, tools, send, run: spy, done: converse(from, { send, run: spy, onMessages: (m) => kept.push(structuredClone(m)), onTool: (n) => tools.push(n) }) };
};
/** Every tool call in a history has its answer in the very next message. */
const answered = (m: Param[]) => m.every((x, i) => typeof x.content === 'string' || (x.content ?? []).every((b) => b.type !== 'tool_use'
  || (m[i + 1]?.content as { tool_use_id?: string }[] | undefined)?.some((r) => r.tool_use_id === b.id)));

test('an answer without tools ends the turn and is kept', async () => {
  const t = talk([reply('end_turn', [text('Вітаю')])]);
  expect(await t.done).toEqual({ stop: 'done', tokens: 122 });
  expect(t.kept.at(-1)).toEqual([...hello, { role: 'assistant', content: [text('Вітаю')] }]);
});

test('several calls are answered in one message, in order, and thinking goes back untouched', async () => {
  const thinking = { type: 'thinking', thinking: '', signature: 'sig' };
  const t = talk([reply('tool_use', [thinking, call('a'), call('b', 'get_overview')]), reply('end_turn', [text('ok')])]);
  await t.done;
  expect(t.seen[1]).toEqual([...hello, { role: 'assistant', content: [thinking, call('a'), call('b', 'get_overview')] }, {
    role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'list_deals ok' }, { type: 'tool_result', tool_use_id: 'b', content: 'get_overview ok' }],
  }]);
  expect(t.tools).toEqual(['list_deals', 'get_overview']);
});

test('a complaint of a tool goes back marked as an error', async () => {
  const t = talk([reply('tool_use', [call('a')]), reply('end_turn', [])], async () => ({ content: 'Missing: bot.', isError: true }));
  await t.done;
  expect((t.seen[1].at(-1)!.content as object[])[0]).toEqual({ type: 'tool_result', tool_use_id: 'a', content: 'Missing: bot.', is_error: true });
});

test('tools run only when Claude stopped for them; a cut-off or refused turn is not kept', async () => {
  for (const [reason, stop] of [['max_tokens', 'cut'], ['refusal', 'refused'], ['schema_enforcement_failed', 'cut'], ['something_new', 'cut']]) {
    const t = talk([reply(reason, [text('half'), call('a')])]);
    expect((await t.done).stop).toBe(stop);
    expect(t.run).not.toHaveBeenCalled();
    expect(t.kept).toEqual([]);
  }
});

test('after 12 steps it stops', async () => {
  const t = talk(Array.from({ length: 20 }, (_, i) => reply('tool_use', [call(`t${i}`)])));
  expect((await t.done).stop).toBe('steps');
  expect(MAX_STEPS).toBe(12);
  expect(t.send).toHaveBeenCalledTimes(12);
  expect(answered(t.kept.at(-1)!)).toBe(true);
});

test('a break between a call and its answer leaves a history that can be sent again', async () => {
  const t = talk([reply('tool_use', [call('a')]), new Error('offline')]);
  await expect(t.done).rejects.toThrow('offline');
  const left = t.kept.at(-1)!;
  expect(t.kept.every(answered)).toBe(true);
  const again = talk([reply('end_turn', [text('ok')])], undefined, left);
  expect((await again.done).stop).toBe('done');
  expect(again.seen[0]).toEqual(left);
});

test('the history that was given is not changed', async () => {
  const given = structuredClone(hello);
  await talk([reply('end_turn', [text('ok')])], undefined, given).done;
  expect(given).toEqual(hello);
});

test('each message says when it was written, by whom, from where, and what happened to the cards', () => {
  expect(contextLine({ now: NOW, me: max, page: '/deals', bots: ['EU-PVP-Alliance', 'EU-PVE-Alliance'], events: ['c1 saved', 'c2 not pressed'] }))
    .toBe('<context>\nNow: Thursday 2026-12-31 18:10, Kyiv\nWriting: Max, not the owner\nPage: /deals\nActive bots: EU-PVP-Alliance, EU-PVE-Alliance\nCards: c1 saved; c2 not pressed\n</context>');
  expect(contextLine({ now: NOW, me: vlad, page: '/computer', bots: [], events: [] })).toBe('<context>\nNow: Thursday 2026-12-31 18:10, Kyiv\nWriting: Vlad, the owner\nPage: /computer\nActive bots: none\n</context>');
});

test('the date is of the moment of writing, also in a chat left open past midnight', () => {
  const at = (iso: string) => contextLine({ now: Date.parse(iso), me: max, page: '/', bots: [], events: [] });
  expect(at('2026-12-31T21:59:00Z')).toContain('Thursday 2026-12-31 23:59');
  expect(at('2026-12-31T22:01:00Z')).toContain('Friday 2027-01-01 00:01');
});
