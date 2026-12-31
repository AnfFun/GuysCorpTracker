/** The part of the browser's speech recognition used here. TypeScript has no types for it. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onaudiostart: () => void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}
type Maker = new () => Recognition;

const maker = (): Maker | undefined => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Firefox on Android can't. */
export const canListen = (): boolean => !!maker();

const BLOCKED = 'The microphone is blocked. Allow it for this site in the browser.';
const FAILED = "Voice input didn't work. Type instead.";
const WHY: Record<string, string | undefined> = {
  'not-allowed': BLOCKED, 'service-not-allowed': BLOCKED, 'no-speech': "Didn't hear anything.",
  network: 'Voice input needs the internet.', 'audio-capture': 'No microphone found.', aborted: undefined,
};

/** Listens in Ukrainian until a pause or `stop`. The browser turns speech into text, itself or through its maker's
 *  service. onReady comes when the microphone is on, which can wait for the person's permission; onText gets everything
 *  heard so far, again with each word; onEnd comes once, with a sentence if it failed. */
export function listen({ onReady, onText, onEnd }: { onReady?: () => void; onText: (heard: string) => void; onEnd: (problem?: string) => void }): { stop: () => void } {
  const r = new (maker()!)();
  let problem: string | undefined, over = false;
  const end = () => {
    if (over) return;
    over = true;
    onEnd(problem);
  };
  r.lang = 'uk-UA';
  r.interimResults = true;
  // Going on through pauses makes Chrome on Android give the same words over and over.
  r.continuous = false;
  r.onaudiostart = () => onReady?.();
  r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(''));
  r.onerror = ({ error }) => { problem = error in WHY ? WHY[error] : FAILED; };
  r.onend = end;
  try {
    r.start();
  } catch {
    problem = FAILED;
    end();
  }
  return { stop: () => r.stop() };
}
