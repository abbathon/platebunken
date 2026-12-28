/**
 * The pure parts of the studio games (games.ts): his echo, which demo beat a record gets until
 * its own sound is there, the record's bars in the tape, and the hand-over at a bar line. No
 * DOM and no audio here, so the rules are tested on their own (record.test.ts).
 */
import { onsetStrength } from "../chop.ts";

/** Rhythms the crew calls in Remiks, in beats from the first hit. */
export const ECHO_CALLS: readonly (readonly number[])[] = [
  [0, 1], [0, 0.5, 1], [0, 1, 1.5], [0, 0.5, 1, 2], [0, 1, 2, 2.5], [0, 0.5, 1.5],
];

/**
 * Whether his answer echoes the call: the same number of hits (one more or fewer is fine from
 * three up — a four-year-old's echo is approximate), and, when the count is equal, gaps in about
 * the same proportions. Times in seconds, his from his first hit.
 */
export function echoes(call: readonly number[], answer: readonly number[], tolerance = 0.4): boolean {
  if (answer.length === 0) return false;
  const slack = call.length >= 3 ? 1 : 0;
  if (Math.abs(answer.length - call.length) > slack) return false;
  if (answer.length !== call.length || call.length < 2) return true;
  const gaps = (t: readonly number[]) => t.slice(1).map((x, i) => x - t[i]);
  const a = gaps(call), b = gaps(answer);
  const sa = a.reduce((s, x) => s + x, 0), sb = b.reduce((s, x) => s + x, 0);
  if (sa <= 0 || sb <= 0) return false;
  return a.every((x, i) => Math.abs(x / sa - b[i] / sb) <= tolerance * Math.max(x / sa, 0.25));
}

/** Which JP-1 pad a key stands in for in a game: the keyboard plays the sixteen in turn from middle C. */
export const keyPad = (note: number): number => (((note - 60) % 16) + 16) % 16;

/** Which demo beat a record gets until its own sound is there: the same one every time. */
export const DEMO_STYLES = ["sol", "hav", "skog"] as const;
export type DemoStyle = (typeof DEMO_STYLES)[number];
export function styleFor(uri: string): DemoStyle {
  let h = 2166136261;
  for (let i = 0; i < uri.length; i++) { h ^= uri.charCodeAt(i); h = Math.imul(h, 16777619); }
  return DEMO_STYLES[(h >>> 0) % 3];
}

// ── the tape: only what played after the pick ──────────────────────

/**
 * Enough of the record to play with: two bars at a slow 60 bpm (four at 120). It has to fit in
 * the helper's tape, which keeps `kiosk_tape_seconds` (12 s). Less, and the game keeps its own beat.
 */
export const TAPE_ENOUGH_SEC = 8;
export const tapeIsEnough = (t: { rate: number; mono: Float32Array } | null): boolean => !!t && t.mono.length / t.rate >= TAPE_ENOUGH_SEC;

/** Seconds from a record going on until its sound is in the tape (Music Assistant, the buffer). */
export const START_LAG = 2.5;

/**
 * How much of the tape is the record he picked. Already playing when he picked it: all of it.
 * Just put on: only what came after the start lag (before that the tape holds the last record).
 */
export function freshSeconds(pickedAt: number, now: number, alreadyPlaying: boolean): number {
  return alreadyPlaying ? Infinity : Math.max(0, now - pickedAt - START_LAG);
}

/** The newest `seconds` of a tape. */
export function newest(t: { rate: number; mono: Float32Array }, seconds: number): { rate: number; mono: Float32Array } {
  const n = Math.min(t.mono.length, Math.floor(seconds * t.rate));
  return { rate: t.rate, mono: t.mono.subarray(t.mono.length - n) };
}

/** Loud enough to be music (RMS), not a paused speaker's silence. */
export function sounds(mono: Float32Array): boolean {
  let s = 0;
  const step = Math.max(1, Math.floor(mono.length / 20000));
  let n = 0;
  for (let i = 0; i < mono.length; i += step) { s += mono[i] * mono[i]; n++; }
  return n > 0 && Math.sqrt(s / n) > 0.004;
}

// ── is it playing? ─────────────────────────────────────────────────

/** How long after a game his record may still be on its way back to the speaker: Music Assistant's start, and the page's look every 2 s. */
export const BACK_MS = 10_000;

/** The game before this one: its record, whether that played, and when the game ended (ms). */
export interface LastGame { uri: string | null; playing: boolean; endedAt: number }

/**
 * Whether his record counts as playing when he picks a game. From one game straight to the next
 * the page still says paused, because the first one held it: it is his record all the same.
 */
export const hisRecordPlays = (r: { uri: string | null; playing: boolean }, last: LastGame | null, now: number): boolean =>
  r.playing || (last !== null && last.playing && r.uri !== null && last.uri === r.uri && now - last.endedAt < BACK_MS);

/**
 * Wait until his record plays; false if he left the game first. It can begin in the middle of a
 * game (from a phone, or late after the game before), and then the demo beat must give way.
 */
export async function untilItPlays(r: { playing: boolean; playsNow?: () => boolean }, live: () => boolean, pause: () => Promise<unknown>): Promise<boolean> {
  if (r.playing) return true;
  if (!r.playsNow) return false;
  while (live()) {
    if (r.playsNow()) return true;
    await pause();
  }
  return false;
}

// ── the record's bars in a tape ────────────────────────────────────

const HOP = 256;

/**
 * Where bar 1 starts in a tape at a known tempo, and how many whole bars follow: the beat grid
 * whose phase catches the most onsets, and of its four beats the one that hits hardest (the
 * kick on one, in most of his records). Null when not even one bar fits.
 */
export function barsOf(mono: Float32Array, rate: number, bpm: number): { start: number; bars: number } | null {
  const beatS = 60 / bpm, barS = beatS * 4;
  if (mono.length / rate < barS) return null;
  const on = onsetStrength(mono);
  const hopS = HOP / rate, beatH = beatS / hopS;
  if (on.length < beatH * 2) return { start: 0, bars: Math.floor(mono.length / rate / barS) };
  // The phase within a beat (in hops) that catches most onsets.
  let best = 0, phase = 0;
  for (let p = 0; p < Math.ceil(beatH); p++) {
    let s = 0;
    for (let k = 0; p + k * beatH < on.length; k++) { const i = Math.round(p + k * beatH); s += on[i] + 0.5 * ((on[i - 1] ?? 0) + (on[i + 1] ?? 0)); }
    if (s > best) { best = s; phase = p; }
  }
  // Which of the four beats is one: the loudest onsets, summed over the bars.
  const sums = [0, 0, 0, 0];
  for (let k = 0; phase + k * beatH < on.length; k++) sums[k % 4] += on[Math.round(phase + k * beatH)];
  const one = sums.indexOf(Math.max(...sums));
  const start = hitNear(mono, rate, (phase + one * beatH) * hopS);
  const bars = Math.floor((mono.length / rate - start) / barS);
  if (bars >= 1) return { start, bars };
  // The first one is too late for a whole bar after it: start a bar earlier if that is in the tape.
  return start - barS >= 0 ? { start: start - barS, bars: 1 } : null;
}

/**
 * The onset frames are 512 samples wide, so a hit is seen up to a frame early: find it to the
 * millisecond — the biggest rise in short-window energy within a frame either side.
 */
function hitNear(mono: Float32Array, rate: number, t: number): number {
  const W = Math.max(16, Math.round(rate * 0.004)), step = Math.max(1, W >> 2);
  const c = Math.round(t * rate), lo = Math.max(W, c - 2 * HOP), hi = Math.min(mono.length - W, c + 3 * HOP);
  const e = (from: number) => { let s = 0; for (let i = from; i < from + W; i++) s += mono[i] * mono[i]; return s; };
  let best = -1, at = c;
  for (let i = lo; i <= hi; i += step) {
    const rise = e(i) - e(i - W);
    if (rise > best) { best = rise; at = i; }
  }
  return Math.max(0, at) / rate;
}

// ── the hand-over: at a bar line, the beat never stops ─────────────

/**
 * Switch the record at the next bar line (at least `lead` s from now), keeping the count: the
 * bar line stays beat `beat` under the new tempo, so the game's beats run on without a jump.
 * Returns the time to start the new record (its bar 1 there) and the clock's new zero.
 */
export function barSwitch(t0: number, bpm: number, now: number, newBpm: number, lead = 0.15): { at: number; beat: number; t0: number } {
  const beatS = 60 / bpm;
  const beat = Math.max(0, Math.ceil((now + lead - t0) / beatS / 4) * 4);
  const at = Math.max(t0 + beat * beatS, now + lead);
  return { at, beat, t0: at - beat * (60 / newBpm) };
}
