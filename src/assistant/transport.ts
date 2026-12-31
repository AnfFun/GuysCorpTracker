import type Anthropic from '@anthropic-ai/sdk';
import { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import { Stream } from '@anthropic-ai/sdk/streaming';
import { supabase } from '../lib/supabase';

type Message = Anthropic.Beta.BetaMessage;
type Param = Anthropic.Beta.BetaMessageParam;

const URL = '/api/assistant';
const KINDS = ['busy', 'credits', 'signin', 'updated', 'too_big', 'off', 'failed'] as const;

/** Why there is no answer. offline: the request didn't get through; the rest are the words of worker/index.ts. */
export type Failure = 'offline' | (typeof KINDS)[number];

export class AssistantError extends Error {
  constructor(readonly kind: Failure) {
    super(kind);
    this.name = 'AssistantError';
  }
}

const token = async (renew: boolean): Promise<string> => {
  const { data } = await (renew ? supabase.auth.refreshSession() : supabase.auth.getSession());
  if (!data.session) throw new AssistantError('signin');
  return data.session.access_token;
};

const post = async (body: string, signal: AbortSignal, renew: boolean): Promise<Response> => {
  const authorization = `Bearer ${await token(renew)}`;
  try {
    return await fetch(URL, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body, signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new AssistantError('offline');
  }
};

/** Sends the conversation and gives Claude's next message, its text as it is written. */
export async function send(version: string, messages: Param[], { onText, signal }: { onText: (piece: string) => void; signal: AbortSignal }): Promise<Message> {
  const body = JSON.stringify({ version, messages });
  let r = await post(body, signal, false);
  // The session can run out while the page lies open: renew it once.
  if (r.status === 401) r = await post(body, signal, true);
  if (!r.ok || !r.body) {
    const word = r.status === 403 ? 'signin' : ((await r.json().catch(() => ({}))) as { error?: string }).error;
    throw new AssistantError(KINDS.find((k) => k === word) ?? 'failed');
  }
  // The Worker passes on what Claude sends as it is; it is read here.
  const stream = BetaMessageStream.fromReadableStream(Stream.fromSSEResponse(r, new AbortController()).toReadableStream());
  stream.on('text', onText);
  // Stop doesn't wait for the stream: a read that is under way may never end.
  let stop = () => {};
  const stopped = new Promise<never>((_ok, no) => { stop = () => { stream.abort(); no(new DOMException('Stopped', 'AbortError')); }; });
  signal.addEventListener('abort', stop);
  try {
    return await Promise.race([stream.finalMessage(), stopped]);
  } catch {
    // Whichever of the two noticed first, a stopped answer is always the same error.
    throw signal.aborted ? new DOMException('Stopped', 'AbortError') : new AssistantError('failed');
  } finally {
    signal.removeEventListener('abort', stop);
  }
}
