import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM } from './prompt';
import { TOOLS } from './tools';

/** The server part of the assistant: it lets partners in, adds the API key, and passes Claude's answer on as it comes.
 *  Everything else on the site is static and never gets here (see wrangler.jsonc). */
export interface Env {
  ANTHROPIC_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

/** Why there is no answer, in a word the page has a sentence for. */
export type Refusal = 'signin' | 'forbidden' | 'updated' | 'too_big' | 'busy' | 'credits' | 'off' | 'failed';

const MODEL = 'claude-sonnet-5-6';
const MAX_BODY = 4 * 1024 * 1024;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Changes with the model, the prompt and the tools: a conversation goes on only with those it began with. */
export const VERSION: Promise<string> = crypto.subtle
  .digest('SHA-256', new TextEncoder().encode(JSON.stringify([MODEL, SYSTEM, TOOLS])))
  .then((d) => hex(d).slice(0, 12));

const refuse = (status: number, error: Refusal) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

const whyNot = (e: unknown): Response => {
  if (e instanceof Anthropic.APIError) {
    // The money is out: the monthly cap (a rate limit with a code of its own), the credits, or the limit set on the
    // workspace. The last two have no code, only these words. Waiting a minute helps none of them.
    if (e.type === 'billing_error' || /spend_limit_reached$/.test(e.errorCode ?? '') || /credit balance is too low|reached your specified .*usage limits/i.test(e.message)) return refuse(402, 'credits');
    if (e instanceof Anthropic.RateLimitError || e.type === 'overloaded_error') return refuse(429, 'busy');
    console.error('assistant: Claude answered', e.status, e.type, e.requestID, e.apiMessage);
  } else {
    console.error('assistant: no answer from Claude', e instanceof Error ? e.name : typeof e);
  }
  return refuse(502, 'failed');
};

/** null when the token belongs to a partner. */
async function stranger(token: string, env: Env, get: typeof fetch): Promise<Response | null> {
  try {
    const r = await get(`${env.SUPABASE_URL}/rest/v1/rpc/is_partner`, {
      method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY!, authorization: token, 'content-type': 'application/json' }, body: '{}',
    });
    if (r.status === 401) return refuse(401, 'signin');
    if (!r.ok) throw new Error(`Supabase answered ${r.status}`);
    return (await r.json()) === true ? null : refuse(403, 'forbidden');
  } catch (e) {
    console.error('assistant: could not check the partner', e instanceof Error ? e.message : e);
    return refuse(502, 'failed');
  }
}

/** What Claude is asked, the same for everyone but for the conversation. The trial (src/assistant/trial) asks the same. */
export const requestOf = (messages: Anthropic.Beta.BetaMessageParam[]): Parameters<Anthropic['beta']['messages']['stream']>[0] => ({
  model: MODEL,
  max_tokens: 16000,
  output_config: { effort: 'medium' },
  system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
  tools: TOOLS,
  cache_control: { type: 'ephemeral' },
  // A false alarm of the safety filter is answered by another model instead of stopping the chat.
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
  messages,
});

export async function handle(req: Request, env: Env, deps: { fetch?: typeof fetch; client?: Anthropic } = {}): Promise<Response> {
  if (new URL(req.url).pathname !== '/api/assistant') return new Response('Not found', { status: 404 });
  if (req.method !== 'GET' && req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST' } });
  if (!env.ANTHROPIC_API_KEY || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return refuse(503, 'off');
  const version = await VERSION;
  if (req.method === 'GET') return Response.json({ version }, { headers: { 'cache-control': 'no-store' } });

  const token = req.headers.get('authorization');
  if (!token?.startsWith('Bearer ')) return refuse(401, 'signin');
  if (Number(req.headers.get('content-length')) > MAX_BODY) return refuse(413, 'too_big');
  const no = await stranger(token, env, deps.fetch ?? ((...a) => fetch(...a)));
  if (no) return no;

  const text = await req.text();
  if (text.length > MAX_BODY) return refuse(413, 'too_big');
  let body: { version?: unknown; messages?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, 'failed');
  }
  if (body.version !== version) return refuse(409, 'updated');
  if (!Array.isArray(body.messages) || !body.messages.length) return refuse(400, 'failed');

  try {
    const client = deps.client ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    // Waits for Claude to accept the request, so that a refusal is still a status and not a broken stream. What comes then
    // goes on as it is: a request has 10 ms of the processor on the free plan, and reading the answer took most of them.
    const answer = await client.beta.messages.create({ ...requestOf(body.messages), stream: true }).asResponse();
    return new Response(answer.body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
  } catch (e) {
    return whyNot(e);
  }
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
