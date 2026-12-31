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
const NONE = 'No microphone found.';
const FAILED = "Voice input didn't work. Type instead.";
const SILENT = "Voice input didn't start. Press the microphone again.";
const DEAF = "The microphone doesn't answer. Try another one.";
const WHY: Record<string, string | undefined> = {
  'not-allowed': BLOCKED, 'service-not-allowed': BLOCKED, 'no-speech': "Didn't hear anything.",
  network: 'Voice input needs the internet.', 'audio-capture': NONE, aborted: undefined,
};

const LOOK = 50;
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Opens the microphone and waits until it gives sound. Bluetooth headphones take a second or three to switch over, and
 *  what is said meanwhile is lost; until then every sample is exactly zero. Gives a way to let the microphone go. */
async function wakeUp(gone: () => boolean): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const close = () => stream.getTracks().forEach((t) => t.stop());
  const ctx = new AudioContext();
  try {
    const ear = ctx.createAnalyser(), heard = new Float32Array(ear.fftSize);
    ctx.createMediaStreamSource(stream).connect(ear);
    for (let i = 0; i < 4000 / LOOK && !gone(); i++) {
      ear.getFloatTimeDomainData(heard);
      if (heard.some((x) => x !== 0)) break;
      await wait(LOOK);
    }
  } finally {
    void ctx.close();
  }
  return close;
}

interface Ear {
  /** The microphone is on and hears: time to speak. */
  onReady?: () => void;
  /** Everything heard so far, again with each word. */
  onText: (heard: string) => void;
  /** Once, with a sentence if it failed. */
  onEnd: (problem?: string) => void;
  /** How long the microphone may take to open, in ms; the person may be reading the browser's question meanwhile. */
  patience?: number;
}

/** Listens in Ukrainian until `stop`, on a phone until a pause. The browser turns speech into text, itself or through
 *  its maker's service. */
export function listen({ onReady, onText, onEnd, patience = 20_000 }: Ear): { stop: () => void } {
  const phone = !!window.matchMedia?.('(pointer: coarse)').matches;
  let r: Recognition | undefined, problem: string | undefined, over = false, began = false, stopped = false;
  let letGo = () => {};
  const end = () => {
    if (over) return;
    over = true;
    letGo();
    onEnd(problem ?? (began || stopped ? undefined : SILENT));
  };
  const fail = (why: string) => { problem = why; end(); };

  const start = () => {
    r = new (maker()!)();
    r.lang = 'uk-UA';
    r.interimResults = true;
    // Going on through pauses makes Chrome on Android give the same words over and over.
    r.continuous = !phone;
    r.onaudiostart = () => { began = true; onReady?.(); };
    r.onresult = (e) => { began = true; onText(Array.from(e.results, (x) => x[0].transcript).join('')); };
    r.onerror = ({ error }) => { problem = error in WHY ? WHY[error] : FAILED; };
    r.onend = end;
    try {
      r.start();
    } catch {
      fail(FAILED);
    }
  };

  // A phone lets only one thing listen at a time, so there the recognition opens the microphone itself.
  if (phone || !navigator.mediaDevices?.getUserMedia) start();
  else {
    const late = setTimeout(() => fail(DEAF), patience);
    wakeUp(() => over).then(
      (close) => { clearTimeout(late); if (over) return close(); letGo = close; start(); },
      (e) => { clearTimeout(late); fail(e?.name === 'NotAllowedError' ? BLOCKED : e?.name === 'NotFoundError' ? NONE : FAILED); },
    );
  }
  return { stop: () => { stopped = true; if (r) r.stop(); else end(); } };
}
