import 'fake-indexeddb/auto';
import type Anthropic from '@anthropic-ai/sdk';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AllData } from '../data/api';
import { ToastProvider } from '../shell/Toast';
import { NOW, deal, world } from '../test/assistant';
import { B, M, PVE, max, vlad } from '../test/fixtures';
import { moving } from '../test/motion';
import { Assistant } from './Assistant';
import { markSeen } from './seen';
import { dropChat } from './store';
import { AssistantError } from './transport';

type Param = Anthropic.Beta.BetaMessageParam;
type Opts = { onText: (t: string) => void; signal: AbortSignal };
const { api, probe, send, readPicture } = vi.hoisted(() => ({
  api: { loadNotes: vi.fn(), readNotes: vi.fn(), sendNotes: vi.fn(), takeBackNotes: vi.fn(), updateMyProfile: vi.fn(), saveExpense: vi.fn(), savePayout: vi.fn(), deletePayout: vi.fn(), saveDeal: vi.fn(), deleteRow: vi.fn(), restoreRow: vi.fn(), saveBooking: vi.fn(), addBookings: vi.fn(), deleteBookings: vi.fn() },
  probe: vi.fn(), send: vi.fn(), readPicture: vi.fn(),
}));
vi.mock('../data/api', () => api);
vi.mock('./probe', () => ({ probe }));
vi.mock('./transport', async (real) => ({ ...(await real<typeof import('./transport')>()), send }));
vi.mock('./images', () => ({ readPicture }));
vi.mock('../lib/supabase', () => ({ supabase: {} }));
let data: AllData;
const reload = vi.fn();
vi.mock('../data/DataProvider', () => ({ useData: () => ({ data, error: null, reload }) }));
vi.mock('../data/PowerProvider', () => ({ usePower: () => ({ power: null, failed: false }) }));
let me = max;
const refreshMe = vi.fn();
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me, refreshMe }) }));

/** What Claude answers, one step after another. */
let script: ((m: Param[], o: Opts) => Promise<object> | object)[];
const says = (text: string) => (_m: Param[], { onText }: Opts) => { onText(text); return { stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 5 } }; };
let n = 0;
const calls = (name: string, input: object) => () => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: `t${++n}`, name, input }], usage: { input_tokens: 10, output_tokens: 5 } });
const NEW = { op: 'add', bot: 'EU-PVE-Alliance', platform: 'eldorado', gold: 300, amount_eur: 33 };

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await dropChat(M);
  data = world();
  me = max;
  localStorage.clear();
  for (const p of [max, vlad]) markSeen(p.id, '2026-12-31');
  script = [];
  for (const f of [...Object.values(api), probe, send, readPicture, reload]) f.mockReset();
  probe.mockResolvedValue('v1');
  api.loadNotes.mockResolvedValue([]);
  api.readNotes.mockResolvedValue(undefined);
  reload.mockImplementation(async () => data);
  api.saveDeal.mockResolvedValue({ ...deal({ id: 'new' }), bot_id: PVE, platform: 'eldorado', occurred_at: new Date(NOW).toISOString(), gold_qty: 300, amount_eur: 33 });
  send.mockImplementation(async (_v: string, m: Param[], o: Opts) => { const step = script.shift(); if (!step) throw new Error('no script'); return step(structuredClone(m), o); });
  readPicture.mockImplementation(async (f: File) => ({ block: { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.name } }, thumb: `data:image/jpeg;base64,${f.name}` }));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  window.matchMedia = ((q: string) => ({ matches: false, media: q })) as never;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const Where = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output>; };
const page = () => render(<MemoryRouter initialEntries={['/deals']}><ToastProvider><Where /><Assistant /></ToastProvider></MemoryRouter>);
const open = async () => {
  const r = page();
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant' }));
  await screen.findByRole('dialog', { name: 'Assistant' });
  return r;
};
const field = () => screen.getByRole('textbox', { name: 'Message' });
const say = async (text: string) => { await userEvent.type(field(), text); await userEvent.keyboard('{Enter}'); };
const log = () => within(screen.getByRole('log'));
/** Past the moment in which Stop takes a press for the second half of a double click on Send. */
const later = () => new Promise((r) => setTimeout(r, 450));
const lastText = () => { const m = send.mock.calls.at(-1)![1] as Param[]; const u = m.filter((x) => x.role === 'user' && Array.isArray(x.content) && x.content.some((b) => b.type === 'text')).at(-1)!; return (u.content as { type: string; text?: string }[]).filter((b) => b.type === 'text').map((b) => b.text).join('\n'); };

test('no circle without the assistant behind it', async () => {
  probe.mockResolvedValue(null);
  page();
  await act(async () => {});
  expect(screen.queryByRole('button', { name: 'Assistant' })).not.toBeInTheDocument();
});

test('the circle opens the chat on its field, and closing goes back to the circle', async () => {
  await open();
  expect(field()).toHaveFocus();
  const circle = screen.getByRole('button', { name: 'Assistant' });
  expect(circle).toHaveAttribute('aria-expanded', 'true');
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Assistant' })).not.toBeInTheDocument();
  expect(circle).toHaveFocus();
});

test('an example fills the field and waits', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'How much is my share now?' }));
  expect(field()).toHaveValue('How much is my share now?');
  expect(send).not.toHaveBeenCalled();
});

test('a phrase becomes a card, and Add deal saves it', async () => {
  script = [calls('propose_deal', NEW), says('Тридцять три євро. Ех.')];
  await open();
  await say('продали 300 золота на ельдорадо пве, 33 євро');
  const card = await screen.findByRole('article', { name: 'New deal' });
  expect(card).toHaveTextContent('€33.00');
  expect(await log().findByText('Тридцять три євро. Ех.')).toBeInTheDocument();
  expect(api.saveDeal).not.toHaveBeenCalled();
  await userEvent.click(within(card).getByRole('button', { name: 'Add deal' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  expect(api.saveDeal).toHaveBeenCalledTimes(1);
  expect(within(card).queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByText('Deal of €33.00 added')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await within(card).findByText('Undone')).toBeInTheDocument();
});

test('a correction leaves one card with buttons', async () => {
  script = [calls('propose_deal', NEW), says('Ось.'), calls('propose_deal', { ...NEW, gold: 350, replaces: 'c1' }), says('Виправив.')];
  await open();
  await say('угода');
  await log().findByText('Ось.');
  await say('ні, 350');
  await log().findByText('Виправив.');
  const [old, now] = screen.getAllByRole('article', { name: 'New deal' });
  expect(old).toHaveTextContent('Replaced');
  expect(within(old).queryByRole('button')).not.toBeInTheDocument();
  expect(now).toHaveTextContent('350 g');
  expect(within(now).getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
});

test('Edit opens the form filled in; saving there closes the card, and Claude hears what was saved', async () => {
  script = [calls('propose_deal', NEW), says('Ось.'), says('Бачу.')];
  await open();
  await say('угода');
  const card = await screen.findByRole('article', { name: 'New deal' });
  await log().findByText('Ось.');
  await userEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  const gold = screen.getByLabelText('Gold in the deal, g');
  expect(gold).toHaveValue('300');
  await userEvent.clear(gold);
  await userEvent.type(gold, '350');
  api.saveDeal.mockResolvedValue({ ...deal({ id: 'new' }), bot_id: PVE, platform: 'eldorado', occurred_at: new Date(NOW).toISOString(), gold_qty: 350, amount_eur: 33 });
  await userEvent.click(within(gold.closest('form')!).getByRole('button', { name: 'Add deal' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  expect(card).toHaveTextContent('350 g');
  await say('записав?');
  await log().findByText('Бачу.');
  expect(lastText()).toContain('Cards: c1 saved through the form: Bot EU-PVE-Alliance, Platform Eldorado, Date 31 Dec 2026, Gold 350 g, Final amount €33.00');
});

test('what was pressed, or not, reaches the next message once', async () => {
  script = [calls('propose_deal', NEW), says('Ось.'), says('Далі.'), says('Ще.')];
  await open();
  await say('угода');
  await log().findByText('Ось.');
  expect(lastText()).toContain('Writing: Max, not the owner\nPage: /deals\nActive bots: EU-PVP-Alliance, EU-PVE-Alliance');
  expect(lastText()).not.toContain('Cards:');
  await say('привіт');
  await log().findByText('Далі.');
  expect(lastText()).toContain('Cards: c1 not pressed');
  await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
  await screen.findByText('Saved');
  await say('а тепер');
  await log().findByText('Ще.');
  expect(lastText()).toContain('Cards: c1 saved');
});

test('answers come from data loaded after the question was asked', async () => {
  const later = { ...world(), deals: [deal({ id: 'fresh', amount_eur: 77 })] };
  reload.mockResolvedValue(later);
  script = [calls('list_deals', {}), calls('list_deals', {}), says('Ок.')];
  await open();
  await say('скільки?');
  await log().findByText('Ок.');
  const results = JSON.stringify(send.mock.calls.at(-1)![1]);
  expect(results).toContain('fresh');
  expect(results).not.toContain('stale');
  expect(reload).toHaveBeenCalledTimes(1);
});

test('when the data cannot be loaded anew, Claude is told it may be old', async () => {
  reload.mockResolvedValue(null);
  script = [calls('list_deals', {}), says('Ок.')];
  await open();
  await say('скільки?');
  await log().findByText('Ок.');
  expect(JSON.stringify(send.mock.calls.at(-1)![1])).toContain('\\"stale\\":true');
});

test('Stop keeps what was written and frees the field', async () => {
  script = [(_m, { onText, signal }) => new Promise((_ok, no) => { onText('Рахую ваші'); signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))); }), says('Знову.')];
  await open();
  await say('скільки?');
  await log().findByText('Рахую ваші');
  await later();
  await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(log().getByText('Рахую ваші')).toBeInTheDocument();
  expect(screen.queryByText("The assistant didn't answer.")).not.toBeInTheDocument();
  await say('ще раз');
  expect(await log().findByText('Знову.')).toBeInTheDocument();
});

test('a failure says what happened, and Try again asks the same thing', async () => {
  script = [() => { throw new AssistantError('offline'); }, says('Тепер так.')];
  await open();
  await say('скільки?');
  expect(await screen.findByText("The assistant didn't answer.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await log().findByText('Тепер так.')).toBeInTheDocument();
  expect(send.mock.calls[1][1]).toEqual(send.mock.calls[0][1]);
  expect(log().getAllByText('скільки?')).toHaveLength(1);
  expect(screen.queryByText("The assistant didn't answer.")).not.toBeInTheDocument();
});

test('each reason has its sentence, and a way on where there is one', async () => {
  await open();
  for (const [kind, sentence, way] of [
    ['busy', 'Busy, try again in a minute.', 'Try again'], ['credits', 'The assistant is out of credits. It will be back when the monthly credits renew.', null],
    ['signin', 'Your session has ended. Sign in again.', null], ['updated', 'The site was updated. Reload the page.', 'Reload'], ['too_big', 'This chat is too long. Start a new one.', null],
  ] as const) {
    script = [() => { throw new AssistantError(kind); }];
    await say('?');
    expect(await screen.findByText(sentence)).toBeInTheDocument();
    for (const b of ['Try again', 'Reload']) expect([kind, b, !!screen.queryByRole('button', { name: b })]).toEqual([kind, b, b === way]);
  }
  script = [() => ({ stop_reason: 'refusal', content: [], usage: { input_tokens: 1, output_tokens: 1 } })];
  await say('?');
  expect(await screen.findByText("I can't help with that.")).toBeInTheDocument();
});

test('the answer is text, never markup', async () => {
  script = [says('<img src=x onerror=alert(1)>')];
  const { container } = await open();
  await say('?');
  expect(await log().findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  expect(container.querySelector('.alog img')).toBeNull();
});

test('Enter sends, Shift+Enter does not; on a phone Enter makes a new line', async () => {
  await open();
  await userEvent.type(field(), 'раз{Shift>}{Enter}{/Shift}два');
  expect(field()).toHaveValue('раз\nдва');
  expect(send).not.toHaveBeenCalled();
  window.matchMedia = ((q: string) => ({ matches: q === '(pointer: coarse)', media: q })) as never;
  await userEvent.type(field(), '{Enter}три');
  expect(field()).toHaveValue('раз\nдва\nтри');
  expect(send).not.toHaveBeenCalled();
  script = [says('Ок.')];
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(await log().findByText('Ок.')).toBeInTheDocument();
  expect(field()).toHaveValue('');
});

test('nothing is sent when there is nothing to send', async () => {
  await open();
  await userEvent.keyboard('{Enter}');
  await userEvent.type(field(), '   {Enter}');
  expect(send).not.toHaveBeenCalled();
});

const shot = (name: string) => new File(['x'], name, { type: 'image/png' });
const paste = (files: File[]) => { const e = createEvent.paste(field(), { clipboardData: { files, getData: () => '' } }); fireEvent(field(), e); return e; };

test('a pasted screenshot is sent with the words, and stays out of the page under the chat', async () => {
  const under = vi.fn();
  document.addEventListener('paste', under);
  script = [says('Бачу.')];
  await open();
  paste([shot('a.png')]);
  expect(await screen.findByRole('button', { name: 'Take off picture 1' })).toBeInTheDocument();
  expect(under).not.toHaveBeenCalled();
  document.removeEventListener('paste', under);
  await say('додай');
  await log().findByText('Бачу.');
  const content = (send.mock.calls[0][1] as Param[])[0].content as { type: string }[];
  expect(content.map((b) => b.type)).toEqual(['text', 'image', 'text']);
  expect(screen.queryByRole('button', { name: 'Take off picture 1' })).not.toBeInTheDocument();
  expect(log().getByRole('img', { name: 'Picture 1' })).toBeInTheDocument();
});

test('a picture alone is enough to send', async () => {
  script = [says('Бачу.')];
  await open();
  paste([shot('a.png')]);
  await screen.findByRole('button', { name: 'Take off picture 1' });
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(await log().findByText('Бачу.')).toBeInTheDocument();
});

test('a fifth picture is refused with a sentence, and so is one that cannot be read', async () => {
  await open();
  paste(['1', '2', '3', '4', '5'].map((x) => shot(`${x}.png`)));
  expect(await screen.findByText('Up to 4 pictures in one message.')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Take off picture/ })).toHaveLength(4);
  await userEvent.click(screen.getByRole('button', { name: 'Take off picture 4' }));
  readPicture.mockRejectedValue(new Error("Couldn't read that picture. Try a PNG or JPEG."));
  paste([shot('bad.heic')]);
  expect(await screen.findByText("Couldn't read that picture. Try a PNG or JPEG.")).toBeInTheDocument();
});

test('dictated words go after the typed ones and wait to be sent', async () => {
  let mic!: { onresult: (e: object) => void; onend: () => void };
  vi.stubGlobal('webkitSpeechRecognition', class { constructor() { mic = this as never; } start() {} stop() { mic.onend(); } });
  await open();
  await userEvent.type(field(), 'додай');
  await userEvent.click(screen.getByRole('button', { name: 'Speak Ukrainian' }));
  expect(screen.getByRole('button', { name: 'Stop listening' })).toHaveAttribute('aria-pressed', 'true');
  act(() => mic.onresult({ results: [[{ transcript: 'триста' }]] }));
  act(() => mic.onresult({ results: [[{ transcript: 'триста золота' }]] }));
  expect(field()).toHaveValue('додай триста золота');
  act(() => mic.onend());
  expect(screen.getByRole('button', { name: 'Speak Ukrainian' })).toBeInTheDocument();
  expect(send).not.toHaveBeenCalled();
});

test('sending while it listens stops it, and words that come late do not land in the empty field', async () => {
  let mic!: { onresult: (e: object) => void; onend: () => void };
  const stop = vi.fn();
  vi.stubGlobal('webkitSpeechRecognition', class { constructor() { mic = this as never; } start() {} stop() { stop(); } });
  script = [says('Ок.')];
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Speak Ukrainian' }));
  act(() => mic.onresult({ results: [[{ transcript: 'привіт' }]] }));
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(stop).toHaveBeenCalled();
  act(() => { mic.onresult({ results: [[{ transcript: 'привіт усім' }]] }); mic.onend(); });
  await log().findByText('Ок.');
  expect(field()).toHaveValue('');
});

test('without speech recognition there is no mic button', async () => {
  await open();
  expect(screen.queryByRole('button', { name: 'Speak Ukrainian' })).not.toBeInTheDocument();
});

test('the chat is there after the page is loaded again, and New chat empties it', async () => {
  script = [calls('propose_deal', NEW), says('Ось.')];
  const first = await open();
  await say('угода');
  await log().findByText('Ось.');
  first.unmount();
  await open();
  expect(await log().findByText('Ось.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
  expect(log().queryByText('Ось.')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'How much is my share now?' })).toBeInTheDocument();
});

test('closing the window does not stop the answer', async () => {
  let finish!: () => void;
  script = [(_m, o) => new Promise((ok) => { finish = () => ok(says('Готово.')(_m, o)); })];
  await open();
  await say('?');
  await waitFor(() => expect(finish).toBeDefined());
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  await act(async () => finish());
  await userEvent.click(screen.getByRole('button', { name: 'Assistant' }));
  expect(log().getByText('Готово.')).toBeInTheDocument();
});

test('a long chat suggests a new one', async () => {
  script = [() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ок.' }], usage: { input_tokens: 100_001, output_tokens: 5 } })];
  await open();
  await say('?');
  expect(await screen.findByText('This chat is getting long. A new one is faster and cheaper.')).toBeInTheDocument();
});

const hangs = (_m: Param[], { signal }: Opts) => new Promise<object>((_ok, no) => { signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))); });

test('a double click on Send asks, and does not stop at once', async () => {
  script = [(m, o) => new Promise((ok, no) => {
    o.signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError')));
    setTimeout(() => ok(says('Ок.')(m, o)), 100);
  })];
  await open();
  await userEvent.type(field(), 'скільки?');
  await userEvent.dblClick(screen.getByRole('button', { name: 'Send' }));
  expect(await log().findByText('Ок.')).toBeInTheDocument();
});

test('a stopped question can be asked again', async () => {
  script = [hangs, says('Тепер так.')];
  await open();
  await say('скільки?');
  await later();
  await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(await screen.findByText('The answer is not finished.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await log().findByText('Тепер так.')).toBeInTheDocument();
  expect(screen.queryByText('The answer is not finished.')).not.toBeInTheDocument();
});

test('Stop works while the data is being loaded', async () => {
  reload.mockReturnValue(new Promise(() => {}));
  script = [calls('list_deals', {})];
  await open();
  await say('скільки?');
  await log().findByText('Reading deals…');
  await later();
  await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(await screen.findByRole('button', { name: 'Send' })).toBeInTheDocument();
});

test('a question left without an answer by closing the page can be asked again', async () => {
  script = [hangs];
  const first = await open();
  await say('скільки?');
  await waitFor(() => expect(send).toHaveBeenCalled());
  first.unmount();
  script = [says('Ось.')];
  await open();
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await log().findByText('Ось.')).toBeInTheDocument();
});

test('Undo in the toast of the form marks the card too', async () => {
  script = [calls('propose_deal', NEW), says('Ось.')];
  await open();
  await say('угода');
  const card = await screen.findByRole('article', { name: 'New deal' });
  await log().findByText('Ось.');
  await userEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  await userEvent.click(within(screen.getByLabelText('Gold in the deal, g').closest('form')!).getByRole('button', { name: 'Add deal' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await within(card).findByText('Undone')).toBeInTheDocument();
});

test('Undo pressed after New chat does not touch a card of the new one', async () => {
  script = [calls('propose_deal', NEW), says('Ось.'), calls('propose_deal', NEW), says('Знову.')];
  await open();
  await say('угода');
  await log().findByText('Ось.');
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  await userEvent.click(within(screen.getByLabelText('Gold in the deal, g').closest('form')!).getByRole('button', { name: 'Add deal' }));
  await screen.findByText('Saved');
  await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
  await say('ще угода');
  await log().findByText('Знову.');
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(api.deleteRow).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByText('Undone')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
});

test('what the microphone is doing is said in words, from the press to the end', async () => {
  let mic!: { onaudiostart: () => void; onerror: (e: object) => void; onend: () => void };
  vi.stubGlobal('webkitSpeechRecognition', class { constructor() { mic = this as never; } start() {} stop() { mic.onend(); } });
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Speak Ukrainian' }));
  expect(screen.getByText('Turning the microphone on. Wait…')).toBeInTheDocument();
  act(() => mic.onaudiostart());
  expect(screen.getByText('Speak now, in Ukrainian.')).toBeInTheDocument();
  act(() => { mic.onerror({ error: 'no-speech' }); mic.onend(); });
  expect(screen.queryByText('Speak now, in Ukrainian.')).not.toBeInTheDocument();
  expect(screen.getByText("Didn't hear anything.")).toBeInTheDocument();
});

test('the last word, which comes a moment after the microphone is switched off, is not lost', async () => {
  let mic!: { onaudiostart: () => void; onresult: (e: object) => void; onend: () => void };
  vi.stubGlobal('webkitSpeechRecognition', class { constructor() { mic = this as never; } start() {} stop() {} });
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Speak Ukrainian' }));
  act(() => { mic.onaudiostart(); mic.onresult({ results: [[{ transcript: 'триста золота на' }]] }); });
  await userEvent.click(screen.getByRole('button', { name: 'Stop listening' }));
  act(() => { mic.onresult({ results: [[{ transcript: 'триста золота на ельдорадо' }]] }); mic.onend(); });
  expect(field()).toHaveValue('триста золота на ельдорадо');
  expect(screen.getByRole('button', { name: 'Speak Ukrainian' })).toBeInTheDocument();
});

const region = (name: string) => log().findByRole('region', { name });

test('what was looked up stands as a table above the words, and the eye opens all of it', async () => {
  data.deals = Array.from({ length: 9 }, (_, i) => deal({ id: `x${i}`, amount_eur: 10 + i, occurred_at: `2026-12-${20 + i}T10:00:00Z` }));
  script = [calls('list_deals', { from: '2026-12-01', to: '2026-12-31' }), says('Дев\'ять угод. Негусто.')];
  await open();
  await say('скільки угод за грудень?');
  const t = await region('Deals'), words = await log().findByText('Дев\'ять угод. Негусто.');
  expect(t.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(t).toHaveTextContent('Dec 2026');
  expect(t).toHaveTextContent('€126.00');
  // A head and the first five; three columns.
  expect(within(t).getAllByRole('row')).toHaveLength(6);
  expect(within(t).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Date', 'Bot', 'Amount']);
  await userEvent.click(within(t).getByRole('button', { name: 'Look at it in full: Deals' }));
  const d = screen.getByRole('dialog', { name: 'Deals' });
  // A head, nine deals and the total.
  expect(within(d).getAllByRole('row')).toHaveLength(11);
  expect(within(d).getAllByRole('columnheader')).toHaveLength(6);
  await userEvent.click(within(d).getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog', { name: 'Deals' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Assistant' })).toBeInTheDocument();
  await userEvent.click(within(t).getByRole('button', { name: 'Show all 9' }));
  expect(screen.getByRole('dialog', { name: 'Deals' })).toBeInTheDocument();
});

test('what was looked up for a card is not shown: the card is the answer', async () => {
  script = [calls('list_deals', {}), calls('propose_deal', NEW), says('Ось.')];
  await open();
  await say('додай ще одну таку');
  await screen.findByRole('article', { name: 'New deal' });
  await log().findByText('Ось.');
  expect(log().queryByRole('region')).not.toBeInTheDocument();
});

test('the same thing looked up twice in one answer is one table; another question brings a new one', async () => {
  script = [calls('list_payouts', {}), calls('list_payouts', {}), says('Одна виплата.'), calls('list_payouts', {}), says('Досі одна.')];
  await open();
  await say('виплати?');
  await log().findByText('Одна виплата.');
  expect(log().getAllByRole('region', { name: 'Payouts' })).toHaveLength(1);
  await say('а тепер?');
  await log().findByText('Досі одна.');
  expect(log().getAllByRole('region', { name: 'Payouts' })).toHaveLength(2);
});

test('when the words do not come, what was found is still there', async () => {
  script = [calls('list_payouts', {}), () => { throw new AssistantError('busy'); }, says('Одна.')];
  await open();
  await say('виплати?');
  await screen.findByText('Busy, try again in a minute.');
  expect(log().getByRole('region', { name: 'Payouts' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await log().findByText('Одна.');
  expect(log().getAllByRole('region', { name: 'Payouts' })).toHaveLength(1);
});

test('the tables are there after the page is loaded again', async () => {
  script = [calls('list_payouts', {}), says('Одна виплата.')];
  const { unmount } = await open();
  await say('виплати?');
  await log().findByText('Одна виплата.');
  unmount();
  await open();
  expect(await region('Payouts')).toHaveTextContent('€100.00');
});

const where = () => screen.getByText(/^\/deals/, { selector: 'output' }).textContent;

test('a row of the table leads to its deal, and the chat steps aside', async () => {
  script = [calls('list_deals', {}), says('Три угоди.')];
  await open();
  await say('угоди?');
  const t = await region('Deals');
  await log().findByText('Три угоди.');
  await userEvent.click(within(t).getByRole('link', { name: '29 Dec 2026' }));
  expect(where()).toBe('/deals?at=d1');
  expect(screen.queryByRole('dialog', { name: 'Assistant' })).not.toBeInTheDocument();
  // It is there as it was. Anywhere on the row does the same, in the window too.
  await userEvent.click(screen.getByRole('button', { name: 'Assistant' }));
  await userEvent.click(within(await region('Deals')).getByRole('button', { name: /in full/ }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Deals' })).getByText('€500.00', { selector: 'tbody td' }));
  expect(where()).toBe('/deals?at=d0');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('a row opened in a new tab leaves the chat as it is', async () => {
  script = [calls('list_deals', {}), says('Три угоди.')];
  await open();
  await say('угоди?');
  const t = await region('Deals');
  await log().findByText('Три угоди.');
  fireEvent.click(within(t).getByRole('link', { name: '29 Dec 2026' }), { metaKey: true });
  expect(where()).toBe('/deals');
  expect(screen.getByRole('dialog', { name: 'Assistant' })).toBeInTheDocument();
});

test('a row that is no record leads nowhere', async () => {
  script = [calls('get_overview', {}), says('Ось.')];
  await open();
  await say('баланс?');
  expect(within(await region('Balance')).queryByRole('link')).not.toBeInTheDocument();
});

test('the circle rocks while an answer is on its way', async () => {
  let done!: (m: object) => void;
  script = [() => new Promise<object>((r) => { done = r; })];
  await open();
  const circle = screen.getByRole('button', { name: 'Assistant' });
  expect(circle).not.toHaveClass('thinking');
  await say('привіт');
  await waitFor(() => expect(circle).toHaveClass('thinking'));
  await act(async () => done({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Йо-хо.' }], usage: { input_tokens: 1, output_tokens: 1 } }));
  expect(circle).not.toHaveClass('thinking');
});

test('words appear one by one while they come, and the text stays the same text', async () => {
  moving();
  let go!: () => void;
  const text = 'Дві угоди.\n\nНегусто, капітане.';
  script = [(_m: Param[], { onText }: Opts) => new Promise<object>((r) => {
    onText('Дві уго'); onText('ди.\n\nНегусто, капітане.');
    go = () => r({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } });
  })];
  await open();
  await say('скільки?');
  const live = await waitFor(() => { const p = document.querySelector('.asays')!; expect(p.textContent).toBe(text); return p; });
  expect([...live.querySelectorAll('span')].map((w) => w.textContent)).toEqual(['Дві', 'угоди.', 'Негусто,', 'капітане.']);
  const word = live.querySelector('span');
  await act(async () => go());
  // The whole answer is here, but its last words are still coming: the same words, not new ones.
  expect(document.querySelectorAll('.asays')).toHaveLength(1);
  expect(document.querySelector('.asays span')).toBe(word);
  // Said, it is plain text, or it would be said again each time the chat is opened.
  await waitFor(() => expect(document.querySelector('.asays')!.innerHTML).toBe(text));
  expect(document.querySelector('.asays')).toBe(live);
});

test('an old answer is not said again', async () => {
  moving();
  script = [says('Дві угоди.')];
  const { unmount } = await open();
  await say('скільки?');
  await waitFor(() => expect(document.querySelector('.asays')?.innerHTML).toBe('Дві угоди.'));
  unmount();
  await open();
  await waitFor(() => expect(document.querySelector('.asays')).toBeInTheDocument());
  expect(document.querySelector('.asays span')).toBeNull();
});

test('a card saved just now draws its tick; one that was saved before does not', async () => {
  const animate = moving();
  script = [calls('propose_deal', NEW), says('Ось.')];
  const { unmount } = await open();
  await say('додай');
  const ticks = () => animate.mock.contexts.filter((el) => (el as unknown as Element).matches('.astate path')).length;
  await userEvent.click(within(await screen.findByRole('article', { name: 'New deal' })).getByRole('button', { name: 'Add deal' }));
  await screen.findByText('Saved');
  expect(ticks()).toBe(1);
  unmount();
  await open();
  await screen.findByText('Saved');
  expect(ticks()).toBe(1);
});

test('an expense card opens the expense form filled in, and shows what was saved there', async () => {
  api.saveExpense.mockImplementation(async (row: object) => ({ id: 'new', payout_id: null, ...row }));
  script = [calls('propose_expense', { op: 'add', what: 'VPN', amount_eur: 10, kind: 'services', paid_by: 'bogdan' }), says('Ось.')];
  await open();
  await say('богдан заплатив 10 за впн');
  const card = await screen.findByRole('article', { name: 'New expense' });
  await log().findByText('Ось.');
  await userEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('What for')).toHaveValue('VPN');
  expect(screen.getByRole('button', { name: 'Paid by Bogdan' })).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Amount, €'));
  await userEvent.type(screen.getByLabelText('Amount, €'), '12');
  await userEvent.click(within(screen.getByLabelText('What for').closest('form')!).getByRole('button', { name: 'Add expense' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  expect(card).toHaveTextContent('€12.00');
  expect(api.saveExpense).toHaveBeenCalledWith(expect.objectContaining({ amount_eur: 12, paid_by: B }));
});

test('a payout card opens the payout form with what it returns, and shows what was saved there', async () => {
  me = vlad;
  api.savePayout.mockResolvedValue('new');
  // What it returned is taken once it is saved: the card has to say what the form said.
  reload.mockImplementation(async () => {
    if (api.savePayout.mock.calls.length) data = { ...data, expenses: data.expenses.map((x) => (x.kind === 'sub' ? { ...x, payout_id: 'new' } : x)) };
    return data;
  });
  script = [calls('propose_payout', { op: 'add', platform: 'g2g', amount_eur: 300, returns: [{ id: 'e1', amount_eur: 10 }] }), says('Ось.')];
  await open();
  await say('вивів 300, поверни богдану 10');
  const card = await screen.findByRole('article', { name: 'New payout' });
  await log().findByText('Ось.');
  await userEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('Return now: Proxy server')).toHaveValue('10');
  await userEvent.clear(screen.getByLabelText('Return now: Proxy server'));
  await userEvent.type(screen.getByLabelText('Return now: Proxy server'), '18');
  await userEvent.click(within(screen.getByLabelText('Amount withdrawn, €').closest('form')!).getByRole('button', { name: 'Save payout' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  expect(card).toHaveTextContent('Max · Bot subscription €24.00, Bogdan · Proxy server €18.00');
  expect(card).not.toHaveTextContent('Not returned');
});

test('a card without a form has no Edit, and saving a profile renews the name everywhere', async () => {
  script = [calls('propose_profile', { name: 'Maks' }), says('Ось.')];
  await open();
  await say('назви мене Maks');
  const card = await screen.findByRole('article', { name: 'Your profile' });
  expect(within(card).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  await userEvent.click(within(card).getByRole('button', { name: 'Save profile' }));
  expect(await within(card).findByText('Saved')).toBeInTheDocument();
  expect(refreshMe).toHaveBeenCalled();
});

test('open, the chat takes the place of the circle, and closing gives it back', async () => {
  await open();
  const circle = screen.getByRole('button', { name: 'Assistant' });
  // Out of sight and out of the way of Tab, but still there for the focus to come back to.
  expect(circle).toHaveClass('open');
  expect(circle).toHaveAttribute('tabindex', '-1');
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Assistant' })).getByRole('button', { name: 'Close' }));
  expect(circle).not.toHaveClass('open');
  expect(circle).toHaveAttribute('tabindex', '0');
  expect(circle).toHaveFocus();
});

test('the pirate in the head of the chat rocks while an answer is on its way', async () => {
  let done!: (m: object) => void;
  script = [() => new Promise<object>((r) => { done = r; })];
  await open();
  const pirate = document.querySelector('.achat header img')!;
  expect(pirate).toHaveAttribute('alt', '');
  expect(pirate).not.toHaveClass('thinking');
  await say('привіт');
  await waitFor(() => expect(pirate).toHaveClass('thinking'));
  await act(async () => done({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Йо-хо.' }], usage: { input_tokens: 1, output_tokens: 1 } }));
  expect(pirate).not.toHaveClass('thinking');
});

test('the field stands in one row with its buttons', async () => {
  await open();
  const row = field().parentElement!;
  // Not with the messages above it.
  expect(within(row).queryByRole('alert')).not.toBeInTheDocument();
  for (const name of ['Attach a picture', 'Send']) expect(within(row).getByRole('button', { name })).toBeInTheDocument();
});

const NEWS = "Assistant: last week's summary";
const unread = () => localStorage.clear();
const told = (step: number) => { const m = send.mock.calls[step][1] as Param[]; return JSON.stringify(m.at(-1)); };

test('a new week marks the circle; opening the chat tells of it, and the mark is gone', async () => {
  unread();
  script = [says('Підсумок тижня: негусто.')];
  const { unmount } = page();
  await userEvent.click(await screen.findByRole('button', { name: NEWS }));
  await screen.findByRole('dialog', { name: 'Assistant' });
  expect(await region('Last week')).toHaveTextContent('21 Dec 2026 – 27 Dec 2026');
  expect(await log().findByText('Підсумок тижня: негусто.')).toBeInTheDocument();
  // Nobody asked: there is no message of the person above it.
  expect(document.querySelector('.you')).toBeNull();
  expect(told(0)).toContain('надіслав сайт');
  expect(told(0)).toContain('last_week');
  expect(screen.getByRole('button', { name: 'Assistant' })).toBeInTheDocument();
  expect(send).toHaveBeenCalledTimes(1);
  unmount();
  await open();
  expect(await region('Last week')).toBeInTheDocument();
  expect(send).toHaveBeenCalledTimes(1);
});

test('the summary is told once, though the window is closed and opened', async () => {
  unread();
  script = [says('Підсумок.')];
  page();
  await userEvent.click(await screen.findByRole('button', { name: NEWS }));
  await log().findByText('Підсумок.');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: 'Assistant' }));
  expect(log().getAllByRole('region', { name: 'Last week' })).toHaveLength(1);
});

test('without Claude the table of the week is there all the same', async () => {
  unread();
  script = [() => { throw new AssistantError('credits'); }];
  page();
  await userEvent.click(await screen.findByRole('button', { name: NEWS }));
  expect(await region('Last week')).toBeInTheDocument();
  expect(await screen.findByText(/out of credits/)).toBeInTheDocument();
});

test('a conversation goes on after the summary, and Claude remembers it', async () => {
  unread();
  script = [says('Підсумок.'), says('Через бота.')];
  page();
  await userEvent.click(await screen.findByRole('button', { name: NEWS }));
  await log().findByText('Підсумок.');
  await say('чому так мало?');
  await log().findByText('Через бота.');
  const m = send.mock.calls[1][1] as Param[];
  expect(m.map((x) => x.role)).toEqual(['user', 'assistant', 'user']);
  expect(JSON.stringify(m[0])).toContain('last_week');
});

test('the summary comes after a conversation that was there, and from data loaded anew', async () => {
  script = [says('Привіт.')];
  const { unmount } = await open();
  await say('привіт');
  await log().findByText('Привіт.');
  unmount();
  unread();
  data = { ...data, deals: [deal({ id: 'late', occurred_at: '2026-12-23T10:00:00Z', amount_eur: 77 })] };
  const fresh = data;
  data = world();
  reload.mockImplementation(async () => fresh);
  script = [says('Підсумок.')];
  page();
  await userEvent.click(await screen.findByRole('button', { name: NEWS }));
  expect(await region('Last week')).toHaveTextContent('€77.00');
  expect(log().getByText('Привіт.').compareDocumentPosition(log().getByRole('region', { name: 'Last week' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

const NOTE = { id: 'n1', from_id: B, to_id: M, body: 'Заплати за впн', created_at: '2026-12-31T15:00:00Z', read_at: null as string | null };

test('a message from another partner marks the circle and joins the conversation that was there', async () => {
  script = [says('Привіт.')];
  const { unmount } = await open();
  await say('привіт');
  await log().findByText('Привіт.');
  unmount();
  api.loadNotes.mockResolvedValue([NOTE, { ...NOTE, id: 'mine', from_id: M, to_id: B }, { ...NOTE, id: 'old', read_at: '2026-12-30T10:00:00Z' }]);
  page();
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant: 1 new message' }));
  const it = await log().findByRole('article', { name: 'Message from Bogdan' });
  expect(it).toHaveTextContent('Заплати за впн');
  // Nothing of the person's own chat is gone, and Claude was not asked for anything.
  expect(log().getByText('Привіт.').compareDocumentPosition(it) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(log().getAllByRole('article')).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(api.readNotes).toHaveBeenCalledWith(['n1']));
  expect(screen.getByRole('button', { name: 'Assistant' })).toBeInTheDocument();
});

test('Claude hears of a shown message once, with what the person says next', async () => {
  api.loadNotes.mockResolvedValue([NOTE]);
  script = [says('Передам.'), says('Угу.')];
  page();
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant: 1 new message' }));
  await log().findByRole('article', { name: 'Message from Bogdan' });
  await say('відповідай, що добре');
  await log().findByText('Передам.');
  expect(lastText()).toContain('Заплати за впн');
  await say('дякую');
  await log().findByText('Угу.');
  expect(JSON.stringify((send.mock.calls.at(-1)![1] as Param[]).at(-1))).not.toContain('Заплати за впн');
});

test('a message is not shown twice, though marking it read failed', async () => {
  api.loadNotes.mockResolvedValue([NOTE]);
  api.readNotes.mockRejectedValue(new Error('offline'));
  const { unmount } = page();
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant: 1 new message' }));
  await log().findByRole('article', { name: 'Message from Bogdan' });
  unmount();
  page();
  await userEvent.click(await screen.findByRole('button', { name: /^Assistant/ }));
  await log().findByRole('article', { name: 'Message from Bogdan' });
  expect(log().getAllByRole('article', { name: 'Message from Bogdan' })).toHaveLength(1);
});

test('without the messages, before their table is there, the assistant works as before', async () => {
  api.loadNotes.mockRejectedValue(new Error('relation does not exist'));
  script = [says('Привіт.')];
  await open();
  await say('привіт');
  expect(await log().findByText('Привіт.')).toBeInTheDocument();
});

test('a sent message says Sent', async () => {
  api.sendNotes.mockResolvedValue([{ id: 'n9' }]);
  script = [calls('propose_message', { to: ['bogdan'], text: 'Комп вільний' }), says('Ось.')];
  await open();
  await say('скажи богдану що комп вільний');
  const card = await screen.findByRole('article', { name: 'Message' });
  await userEvent.click(within(card).getByRole('button', { name: 'Send' }));
  expect(await within(card).findByText('Sent')).toBeInTheDocument();
  expect(api.sendNotes).toHaveBeenCalledWith([B], 'Комп вільний');
});

test('with both a summary and a message, the message comes last, where it is seen', async () => {
  unread();
  api.loadNotes.mockResolvedValue([NOTE]);
  script = [says('Підсумок.')];
  page();
  await userEvent.click(await screen.findByRole('button', { name: 'Assistant: 2 new messages' }));
  const note = await log().findByRole('article', { name: 'Message from Bogdan' });
  expect(log().getByText('Підсумок.').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
