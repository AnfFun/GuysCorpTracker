import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { canListen, listen } from './voice';

class Fake {
  static last: Fake;
  lang = ''; interimResults = false; continuous = true;
  onaudiostart?: () => void; onresult?: (e: object) => void; onerror?: (e: object) => void; onend?: () => void;
  start = vi.fn(); stop = vi.fn(() => this.onend?.()); abort = vi.fn();
  constructor() { Fake.last = this; }
  hears(...parts: string[]) { this.onresult?.({ results: parts.map((transcript) => [{ transcript }]) }); }
}
const onText = vi.fn(), onEnd = vi.fn();
beforeEach(() => { vi.stubGlobal('webkitSpeechRecognition', Fake); onText.mockReset(); onEnd.mockReset(); });
afterEach(() => vi.unstubAllGlobals());

test('it listens in Ukrainian and gives the words as they come', () => {
  listen({ onText, onEnd });
  expect(Fake.last).toMatchObject({ lang: 'uk-UA', interimResults: true, continuous: false });
  expect(Fake.last.start).toHaveBeenCalled();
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
  expect(said('aborted')).toBeUndefined();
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
