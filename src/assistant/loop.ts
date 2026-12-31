import type Anthropic from '@anthropic-ai/sdk';
import { kyivDateOf, kyivTimeOf } from '../lib/dates';
import type { Profile } from '../lib/types';
import type { ToolAnswer } from './types';

type Message = Anthropic.Beta.BetaMessage;
type Param = Anthropic.Beta.BetaMessageParam;

/** How many times Claude may be asked for one message of a person: enough to look things up, not to go round in circles. */
export const MAX_STEPS = 12;

/** done: a whole answer. refused: Claude won't. cut: the answer broke off. steps: too many tools without an answer. */
export type Stop = 'done' | 'refused' | 'cut' | 'steps';

interface Talk {
  send: (messages: Param[]) => Promise<Message>;
  run: (name: string, input: unknown) => Promise<ToolAnswer>;
  /** The history after each step that is whole: every tool call in it has its answer. */
  onMessages: (messages: Param[]) => void;
  onTool: (name: string) => void;
}

const sizeOf = ({ usage: u }: Message): number => u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + u.output_tokens;

/** Lets Claude look things up and make cards until it has its answer. The history is only added to: Claude refuses one
 *  whose earlier messages have changed. A turn that broke off is left out, so the same history can be sent again. */
export async function converse(messages: Param[], { send, run, onMessages, onTool }: Talk): Promise<{ stop: Stop; tokens: number }> {
  let history = messages, tokens = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    const m = await send(history);
    tokens = sizeOf(m);
    if (m.stop_reason === 'refusal') return { stop: 'refused', tokens };
    // Anything but these two can leave a half-written tool call behind, which must not run.
    if (m.stop_reason !== 'end_turn' && m.stop_reason !== 'tool_use') return { stop: 'cut', tokens };
    const said: Param = { role: 'assistant', content: m.content };
    if (m.stop_reason === 'end_turn') {
      onMessages([...history, said]);
      return { stop: 'done', tokens };
    }
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const b of m.content) {
      if (b.type !== 'tool_use') continue;
      onTool(b.name);
      const a = await run(b.name, b.input);
      results.push({ type: 'tool_result', tool_use_id: b.id, content: a.content, ...(a.isError && { is_error: true }) });
    }
    history = [...history, said, { role: 'user', content: results }];
    onMessages(history);
  }
  return { stop: 'steps', tokens };
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'Europe/Kyiv' });

/** What each message of a person begins with, for Claude only. The date goes here and not into the system prompt, which
 *  has to stay the same for everyone and every day. */
export const contextLine = ({ now, me, page, bots, events, notes = [] }: { now: number; me: Profile; page: string; bots: string[]; events: string[]; notes?: { from: string; text: string }[] }): string => {
  const iso = new Date(now).toISOString();
  return [
    '<context>',
    `Now: ${WEEKDAY.format(now)} ${kyivDateOf(iso)} ${kyivTimeOf(iso)}, Kyiv`,
    `Writing: ${me.display_name}, ${me.is_owner ? 'the owner' : 'not the owner'}`,
    `Page: ${page}`,
    // Named here, or Claude would have to ask for them before every deal.
    `Active bots: ${bots.join(', ') || 'none'}`,
    ...(events.length ? [`Cards: ${events.join('; ')}`] : []),
    // Another person's words: quoted, and unable to end this block.
    ...notes.map((n) => `Message from ${n.from}, shown to the person: ${JSON.stringify(n.text).replace(/</g, '\\u003c')}`),
    '</context>',
  ].join('\n');
};
