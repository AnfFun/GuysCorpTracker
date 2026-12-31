import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { canListen, listen } from './voice';

const pointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q === '(pointer: coarse)' }));

class Fake {
  static last: Fake;
  lang = ''; interimResults = false; continuous = true;
  onaudiostart?: () => void; onresult?: (e: object) => void; onerror?: (e: object) => void; onend?: () => void;
  start = vi.fn(); stop = vi.fn(() => this.onend?.()); abort = vi.fn();
  constructor() { Fake.last = this; }
  begins() { this.onaudiostart?.(); }
  hears(...parts: string[]) { this.onresult?.({ results: parts.map((transcript) => [{ transcript }]) }); }
}
const onText = vi.fn(), onEnd = vi.fn();
beforeEach(() => { vi.stubGlobal('webkitSpeechRecognition', Fake); onText.mockReset(); onEnd.mockReset(); });
afterEach(() => vi.unstubAllGlobals());

test('it listens in Ukrainian and gives the words as they come', () => {
  listen({ onText, onEnd });
  expect(Fake.last).toMatchObject({ lang: 'uk-UA', interimResults: true });
  expect(Fake.last.start).toHaveBeenCalled();
  Fake.last.begins();
  Fake.last.hears('триста');
  Fake.last.hears('триста золота ', 'на ельдорадо');
  expect(onText.mock.calls).toEqual([['триста'], ['триста золота на ельдорадо']]);
  Fake.last.onend!();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
});

test('it says when the microphone is really on: the browser may ask for permission first', () => {
  const onReady = vi.fn();
  listen({ onText, onEnd, onReady });
  expect(onReady).not.toHaveBeenCalled();
  Fake.last.onaudiostart!();
  expect(onReady).toHaveBeenCalledTimes(1);
});

test('each way it can fail has its sentence, and stopping it is not a failure', () => {
  const said = (error: string) => { onEnd.mockReset(); listen({ onText, onEnd }); Fake.last.onerror!({ error }); Fake.last.onend!(); expect(onEnd).toHaveBeenCalledTimes(1); return onEnd.mock.calls[0][0]; };
  expect(said('not-allowed')).toBe('The microphone is blocked. Allow it for this site in the browser.');
  expect(said('service-not-allowed')).toBe('The microphone is blocked. Allow it for this site in the browser.');
  expect(said('no-speech')).toBe("Didn't hear anything.");
  expect(said('network')).toBe('Voice input needs the internet.');
  expect(said('audio-capture')).toBe('No microphone found.');
  expect(said('language-not-supported')).toBe("Voice input didn't work. Type instead.");
  // The browser gave up by itself, without a word.
  expect(said('aborted')).toBe("Voice input didn't start. Press the microphone again.");
});

test('stopping keeps what comes last, and a browser that refuses to start says so', () => {
  const l = listen({ onText, onEnd });
  l.stop();
  expect(Fake.last.stop).toHaveBeenCalled();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
  onEnd.mockReset();
  vi.stubGlobal('webkitSpeechRecognition', class extends Fake { start = vi.fn(() => { throw new DOMException('busy', 'InvalidStateError'); }); });
  listen({ onText, onEnd });
  expect(onEnd).toHaveBeenCalledExactlyOnceWith("Voice input didn't work. Type instead.");
});

test('it knows when the browser cannot listen', () => {
  expect(canListen()).toBe(true);
  vi.unstubAllGlobals();
  expect(canListen()).toBe(false);
});

test('at a computer a pause does not end it; on a phone it does, or Chrome there repeats the words', () => {
  pointer(false);
  listen({ onText, onEnd });
  expect(Fake.last.continuous).toBe(true);
  pointer(true);
  listen({ onText, onEnd });
  expect(Fake.last.continuous).toBe(false);
});

test('a browser that ends without having listened, and without a word, is not left unexplained', () => {
  listen({ onText, onEnd });
  Fake.last.onend!();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith("Voice input didn't start. Press the microphone again.");
});

/** A microphone that is silent for its first `zeros` looks, as Bluetooth headphones are while they switch over. */
const microphone = (zeros: number) => {
  const off = vi.fn();
  let looks = 0;
  vi.stubGlobal('AudioContext', class {
    createAnalyser() { return { fftSize: 8, getFloatTimeDomainData: (b: Float32Array) => b.fill(looks++ < zeros ? 0 : 0.01) }; }
    createMediaStreamSource() { return { connect: vi.fn() }; }
    close = vi.fn(async () => {});
  });
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: off }] }));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return { off, getUserMedia, looks: () => looks };
};

test('at a computer it starts only when the microphone really gives sound, and lets it go at the end', async () => {
  pointer(false);
  const m = microphone(4), onReady = vi.fn();
  Fake.last = undefined as never;
  listen({ onText, onEnd, onReady });
  await vi.waitFor(() => expect(m.looks()).toBeGreaterThan(1));
  expect(Fake.last).toBeUndefined();
  await vi.waitFor(() => expect(Fake.last?.start).toHaveBeenCalled());
  expect(m.looks()).toBe(5);
  expect(m.off).not.toHaveBeenCalled();
  Fake.last.begins();
  expect(onReady).toHaveBeenCalledTimes(1);
  Fake.last.onend!();
  expect(m.off).toHaveBeenCalled();
});

test('stopped while the microphone is still waking up, it never starts', async () => {
  pointer(false);
  const m = microphone(1000);
  Fake.last = undefined as never;
  const l = listen({ onText, onEnd });
  await vi.waitFor(() => expect(m.looks()).toBeGreaterThan(1));
  l.stop();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
  await vi.waitFor(() => expect(m.off).toHaveBeenCalled());
  expect(Fake.last).toBeUndefined();
});

test('a microphone that is refused, missing or does not answer has its sentence', async () => {
  pointer(false);
  const why = async (get: () => Promise<unknown>) => { onEnd.mockReset(); vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: get } }); listen({ onText, onEnd, patience: 60 }); await vi.waitFor(() => expect(onEnd).toHaveBeenCalled()); return onEnd.mock.calls[0][0]; };
  expect(await why(async () => { throw new DOMException('', 'NotAllowedError'); })).toBe('The microphone is blocked. Allow it for this site in the browser.');
  expect(await why(async () => { throw new DOMException('', 'NotFoundError'); })).toBe('No microphone found.');
  expect(await why(() => new Promise(() => {}))).toBe("The microphone doesn't answer. Try another one.");
});
