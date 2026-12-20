/** Sound effects made with Web Audio, so there are no files to load or license. */
type Note = [freq: number, at: number, length: number, type?: OscillatorType, gain?: number];
const SOUNDS = {
  tick: [[880, 0, 0.05, "square", 0.04]],
  tap: [[520, 0, 0.06, "triangle", 0.12]],
  flash: [[392, 0, 0.09, "triangle", 0.12], [784, 0.06, 0.16, "triangle", 0.12]],
  correct: [[659, 0, 0.09, "triangle", 0.18], [988, 0.08, 0.22, "triangle", 0.18]],
  wrong: [[196, 0, 0.14, "sawtooth", 0.08], [147, 0.12, 0.24, "sawtooth", 0.08]],
  streak: [[659, 0, 0.08, "triangle", 0.16], [831, 0.07, 0.08, "triangle", 0.16], [988, 0.14, 0.08, "triangle", 0.16], [1319, 0.21, 0.3, "triangle", 0.18]],
  round: [[131, 0, 0.5, "sawtooth", 0.1], [262, 0.12, 0.4, "sawtooth", 0.07], [392, 0.24, 0.5, "triangle", 0.14]],
  win: [[523, 0, 0.14, "triangle", 0.2], [659, 0.14, 0.14, "triangle", 0.2], [784, 0.28, 0.14, "triangle", 0.2], [1047, 0.42, 0.6, "triangle", 0.22]],
} satisfies Record<string, Note[]>;

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();
const KEY = "mf-muted";

export const isMuted = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function setMuted(m: boolean) {
  try { localStorage.setItem(KEY, m ? "1" : "0"); } catch { /* private browsing */ }
  listeners.forEach((l) => l());
}
export const onMuteChange = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Browsers allow sound only after a tap, so the first tap anywhere unlocks it. */
export function unlockSound() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}

export function play(name: keyof typeof SOUNDS) {
  if (!ctx || ctx.state !== "running" || isMuted()) return;
  for (const [freq, at, length, type = "sine", gain = 0.15] of SOUNDS[name] as Note[]) {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    const t = ctx.currentTime + at;
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length);
  }
}
