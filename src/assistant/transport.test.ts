import { beforeEach, expect, test, vi } from 'vitest';
import { probe } from './probe';
import { AssistantError, send } from './transport';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { auth } }));
const fetcher = vi.fn();
const session = (access_token: string | null) => ({ data: { session: access_token ? { access_token } : null }, error: null });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const events = [
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 3, output_tokens: 0 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: null } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'При' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'віт' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 2 } },
  { type: 'message_stop' },
];
const streamed = (list: { type: string }[] = events) => new Response(list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const go = (o: Partial<Parameters<typeof send>[2]> = {}) => send('v1', [{ role: 'user', content: 'hi' }], { onText: () => {}, signal: new AbortController().signal, ...o });

beforeEach(() => {
  vi.stubGlobal('fetch', fetcher.mockReset());
  auth.getSession.mockReset().mockResolvedValue(session('old'));
  auth.refreshSession.mockReset().mockResolvedValue(session('new'));
});

test('the probe gives the version', async () => {
  fetcher.mockResolvedValue(json({ version: 'abc' }));
  expect(await probe()).toBe('abc');
});

test('the probe takes anything else for "no assistant": no server, no secrets, the HTML of a host without the Worker', async () => {
  fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect(await probe()).toBeNull();
  fetcher.mockResolvedValueOnce(json({ error: 'off' }, 503));
  expect(await probe()).toBeNull();
  fetcher.mockResolvedValueOnce(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
  expect(await probe()).toBeNull();
});

test('the text comes piece by piece, and the whole answer at the end', async () => {
  fetcher.mockResolvedValue(streamed());
  const pieces: string[] = [];
  const m = await go({ onText: (t) => pieces.push(t) });
  expect(pieces.join('')).toBe('Привіт');
  expect(m).toMatchObject({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Привіт' }] });
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe('/api/assistant');
  expect(init.headers.authorization).toBe('Bearer old');
  expect(JSON.parse(init.body)).toEqual({ version: 'v1', messages: [{ role: 'user', content: 'hi' }] });
});

test('an expired session is renewed once, then asks to sign in', async () => {
  fetcher.mockResolvedValueOnce(json({ error: 'signin' }, 401)).mockResolvedValueOnce(streamed());
  await go();
  expect(fetcher.mock.calls[1][1].headers.authorization).toBe('Bearer new');
  fetcher.mockImplementation(async () => json({ error: 'signin' }, 401));
  await expect(go()).rejects.toMatchObject({ kind: 'signin' });
  expect(auth.refreshSession).toHaveBeenCalledTimes(2);
  auth.getSession.mockResolvedValue(session(null));
  await expect(go()).rejects.toMatchObject({ kind: 'signin' });
});

test('each refusal keeps its word, and one the page does not know is a failure', async () => {
  for (const [status, error, kind] of [[429, 'busy', 'busy'], [402, 'credits', 'credits'], [409, 'updated', 'updated'], [413, 'too_big', 'too_big'], [503, 'off', 'off'], [403, 'forbidden', 'signin'], [502, 'failed', 'failed'], [500, 'surprise', 'failed']] as const) {
    fetcher.mockResolvedValueOnce(json({ error }, status));
    await expect(go()).rejects.toMatchObject({ kind });
  }
  fetcher.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
  await expect(go()).rejects.toMatchObject({ kind: 'failed' });
});

test('no connection, and one lost in the middle of an answer', async () => {
  fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(go()).rejects.toMatchObject({ kind: 'offline' });
  fetcher.mockResolvedValueOnce(streamed(events.slice(0, 4)));
  await expect(go()).rejects.toBeInstanceOf(AssistantError);
});

test('an error Claude reports in the middle of an answer is a failure, not half an answer', async () => {
  fetcher.mockResolvedValueOnce(streamed([...events.slice(0, 3), { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } as never]));
  await expect(go()).rejects.toMatchObject({ kind: 'failed' });
});

test('Stop is told apart from a failure', async () => {
  const c = new AbortController();
  fetcher.mockImplementation((_u, { signal }: RequestInit) => new Promise((_ok, no) => signal!.addEventListener('abort', () => no(new DOMException('stopped', 'AbortError')))));
  const p = go({ signal: c.signal });
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalled());
  c.abort();
  await expect(p).rejects.toMatchObject({ name: 'AbortError' });
});

test('Stop in the middle of an answer ends it', async () => {
  const c = new AbortController();
  const half = await streamed(events.slice(0, 3)).text();
  fetcher.mockResolvedValue(new Response(new ReadableStream({ start: (s) => s.enqueue(new TextEncoder().encode(half)) })));
  const p = go({ signal: c.signal, onText: () => c.abort() });
  await expect(p).rejects.toMatchObject({ name: 'AbortError' });
});
