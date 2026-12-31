// @vitest-environment node
import Anthropic from '@anthropic-ai/sdk';
import { beforeEach, expect, test, vi } from 'vitest';
import { VERSION, handle, type Env } from './index';
import { SYSTEM } from './prompt';

const env: Env = { ANTHROPIC_API_KEY: 'sk-secret', SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon' };
const messages = [{ role: 'user', content: 'привіт' }];
const create = vi.fn();
const supabase = vi.fn();
const deps = { fetch: supabase as unknown as typeof fetch, client: { beta: { messages: { create } } } as unknown as Anthropic };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const SSE = 'event: message_start\ndata: {"type":"message_start"}\n\n';
const answers = (text: string) => ({ asResponse: async () => new Response(text, { headers: { 'content-type': 'text/event-stream', 'request-id': 'req_1', 'set-cookie': 'a=b' } }) });
const fails = (e: unknown) => ({ asResponse: async () => { throw e; } });
const post = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer token' }) =>
  new Request('https://site.test/api/assistant', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = (path = '/api/assistant') => new Request(`https://site.test${path}`);
const ask = async (over: object = {}) => handle(post({ version: await VERSION, messages, ...over }), env, deps);
const refusal = async (r: Response) => [r.status, (await r.json() as { error: string }).error];

beforeEach(() => {
  create.mockReset().mockReturnValue(answers(SSE));
  supabase.mockReset().mockImplementation(async () => json(true));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

test('it says which version answers, and that it is off without its secrets', async () => {
  const r = await handle(get(), env, deps);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ version: await VERSION });
  expect(await VERSION).toMatch(/^[0-9a-f]{12}$/);
  for (const name of ['ANTHROPIC_API_KEY', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'] as const) {
    expect(await refusal(await handle(get(), { ...env, [name]: undefined }, deps))).toEqual([503, 'off']);
  }
});

test('a partner gets what Claude sends as it comes, untouched: reading it here would cost more time than a request has', async () => {
  const claude = answers(SSE), body = await claude.asResponse();
  create.mockReturnValueOnce({ asResponse: async () => body });
  const r = await ask();
  expect(r.status).toBe(200);
  expect(r.body).toBe(body.body);
  expect(create.mock.calls[0][0].stream).toBe(true);
  expect(r.headers.get('content-type')).toBe('text/event-stream');
  // Nothing of Claude's own headers goes on to the browser.
  expect([...r.headers.keys()].sort()).toEqual(['cache-control', 'content-type']);
  expect(await r.text()).toBe(SSE);
  const [url, init] = supabase.mock.calls[0];
  expect(url).toBe('https://db.test/rest/v1/rpc/is_partner');
  expect(init).toMatchObject({ method: 'POST', headers: { apikey: 'anon', authorization: 'Bearer token' } });
});

test('Claude is never called for someone who is not a partner', async () => {
  expect(await refusal(await handle(post({ version: await VERSION, messages }, {}), env, deps))).toEqual([401, 'signin']);
  expect(supabase).not.toHaveBeenCalled();
  supabase.mockResolvedValueOnce(json({ code: 'PGRST301' }, 401));
  expect(await refusal(await ask())).toEqual([401, 'signin']);
  supabase.mockResolvedValueOnce(json(false));
  expect(await refusal(await ask())).toEqual([403, 'forbidden']);
  supabase.mockResolvedValueOnce(json({ message: 'paused' }, 540));
  expect(await refusal(await ask())).toEqual([502, 'failed']);
  supabase.mockRejectedValueOnce(new Error('unreachable'));
  expect(await refusal(await ask())).toEqual([502, 'failed']);
  expect(create).not.toHaveBeenCalled();
});

test('only the conversation comes from the browser', async () => {
  await ask({ model: 'claude-opus-5-6', system: 'x', tools: [], max_tokens: 1 });
  const sent = create.mock.calls[0][0];
  expect(sent).toMatchObject({ model: 'claude-sonnet-5-6', max_tokens: 16000, output_config: { effort: 'medium' }, fallbacks: 'default', messages });
  expect(sent.system).toEqual([{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }]);
  expect(sent.tools.length).toBeGreaterThan(0);
});

test('a page from before an update is told so', async () => {
  expect(await refusal(await ask({ version: 'old' }))).toEqual([409, 'updated']);
  expect(create).not.toHaveBeenCalled();
});

test('what is not a conversation is refused', async () => {
  expect(await refusal(await handle(post('not json'), env, deps))).toEqual([400, 'failed']);
  expect(await refusal(await ask({ messages: [] }))).toEqual([400, 'failed']);
  expect(await refusal(await ask({ messages: 'x' }))).toEqual([400, 'failed']);
  expect(create).not.toHaveBeenCalled();
});

test('a conversation over 4 MB is too big, whatever its header says', async () => {
  const big = [{ role: 'user', content: 'x'.repeat(4 * 1024 * 1024) }];
  expect(await refusal(await ask({ messages: big }))).toEqual([413, 'too_big']);
  expect(await refusal(await handle(post({ version: await VERSION, messages }, { authorization: 'Bearer token', 'content-length': '9999999' }), env, deps))).toEqual([413, 'too_big']);
  expect(create).not.toHaveBeenCalled();
});

const api = (status: number, type: string, message: string, error_code?: string) =>
  Anthropic.APIError.generate(status, { type: 'error', error: { type, message, ...(error_code && { details: { error_code } }) } }, message, new Headers());

test('what Claude refuses becomes a word the site knows', async () => {
  const cases: [unknown, number, string][] = [
    [api(429, 'rate_limit_error', 'slow down'), 429, 'busy'],
    [api(529, 'overloaded_error', 'overloaded'), 429, 'busy'],
    [api(402, 'billing_error', 'pay'), 402, 'credits'],
    // The month's limit of the workspace: waiting a minute won't help.
    [api(429, 'rate_limit_error', 'limit', 'enforced_spend_limit_reached'), 402, 'credits'],
    [api(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'), 402, 'credits'],
    // The limit Max set on the workspace, and one on the whole organization.
    [api(400, 'invalid_request_error', 'You have reached your specified workspace API usage limits. You will regain access on 2027-02-01 at 00:00 UTC.'), 402, 'credits'],
    [api(400, 'invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-02-01 at 00:00 UTC.'), 402, 'credits'],
    [api(400, 'invalid_request_error', 'messages: something'), 502, 'failed'],
    [api(401, 'authentication_error', 'invalid x-api-key'), 502, 'failed'],
    [new Error('boom'), 502, 'failed'],
  ];
  for (const [error, status, word] of cases) {
    create.mockReturnValueOnce(fails(error));
    expect(await refusal(await ask())).toEqual([status, word]);
  }
});

test('no answer carries the key, and the log has no conversation', async () => {
  create.mockReturnValueOnce(fails(new Error('request with sk-secret failed')));
  const r = await ask({ messages: [{ role: 'user', content: 'таємниця' }] });
  expect(JSON.stringify([...r.headers]) + await r.text()).not.toContain('sk-secret');
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('таємниця');
});

test('nothing else lives under /api', async () => {
  expect((await handle(get('/api/other'), env, deps)).status).toBe(404);
  expect((await handle(new Request('https://site.test/api/assistant', { method: 'DELETE' }), env, deps)).status).toBe(405);
});
