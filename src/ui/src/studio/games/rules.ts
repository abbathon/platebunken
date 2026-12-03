/**
 * The studio games' rules (plan §9b, research/14), as plain arithmetic: what counts as an
 * answer, how a sequence grows, where singing starts and stops. No sound and no screen, so
 * node:test checks them; games.ts plays them.
 *
 * Two rules from the research run through all of it:
 *   - **A miss costs nothing.** No function here returns a failure he would see. A mismatch
 *     only decides what the machine does next (play the call again, a shorter sequence).
 *   - **Time, loudness and tempo before pitch.** Nothing here judges how high he sings.
 */
import type { Bank } from "../midi.ts";
import { STEPS } from "../pattern.ts";

// ── Ekko: echo drumming ───────────────────────────────────────────

/** Call rhythms, in beats from the first hit: two to four hits, near his own tapping speed. */
export const ECHO_CALLS: readonly (readonly number[])[] = [
  [0, 1], [0, 0.5, 1], [0, 1, 1.5], [0, 0.5, 1, 2], [0, 1, 2, 2.5], [0, 0.5, 1.5],
];

/** Drums a call is played on: kick, snare, clap, low tom. One per call. */
export const ECHO_PADS = [0, 1, 4, 5] as const;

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

/** A call as loop steps (four to a beat), for the layer it becomes when he echoes it. */
export function callSteps(call: readonly number[], startBeat = 0): number[] {
  return call.map((b) => Math.round((startBeat + b) * 4) % STEPS);
}

// ── Huskespill: Simon, two to four ────────────────────────────────

/** Span by profile: a four-year-old remembers about three in a row (research/14, rule 5). */
export const SIMON_MIN = 2;
export const SIMON_MAX = 4;

/** The next length: one more after a full echo, one fewer (never below two) otherwise. */
export const nextSimonLength = (len: number, matched: boolean, max = SIMON_MAX): number =>
  matched ? Math.min(max, len + 1) : Math.max(SIMON_MIN, len - 1);

/** A sequence of pads with no pad twice in a row, from `rand` (0..1). */
export function simonSequence(len: number, rand: () => number, pads = 16): number[] {
  const out: number[] = [];
  while (out.length < len) {
    const p = Math.floor(rand() * pads);
    if (p !== out[out.length - 1]) out.push(p);
  }
  return out;
}

/** How far his repetition has got: "going" while it still matches, "done" or "off". */
export function simonProgress(seq: readonly number[], played: readonly number[]): "going" | "done" | "off" {
  for (let i = 0; i < played.length; i++) if (played[i] !== seq[i]) return "off";
  return played.length >= seq.length ? "done" : "going";
}

// ── Lysjakt: catch the light ──────────────────────────────────────

/** The next lit pad: anywhere but where the light just was. */
export function nextLight(prev: number, rand: () => number, pads = 16): number {
  const p = Math.floor(rand() * (pads - 1));
  return p >= prev ? p + 1 : p;
}

// ── Kjempe og mus: loud and soft ──────────────────────────────────

export type Size = "giant" | "mouse" | "between";

/** A hit's size from its velocity (0..1). The middle is neither, so both ends are clear. */
export const sizeOf = (v: number): Size => (v >= 0.6 ? "giant" : v <= 0.35 ? "mouse" : "between");

// ── Gjøk: singing back ────────────────────────────────────────────

export interface Burst { start: number; end: number; peak: number }

/**
 * Where he sang, from loudness frames (RMS 0..1, `frameS` apart): runs above `threshold`,
 * joined across gaps shorter than `joinS` (a breath inside "gjøk-gjøk" is one answer per
 * syllable, not ten), dropping blips shorter than `minS` (a cough, a bump).
 */
export function voiceBursts(levels: readonly number[], frameS: number, threshold: number, joinS = 0.12, minS = 0.12): Burst[] {
  const out: Burst[] = [];
  let cur: Burst | null = null;
  let quiet = 0;
  levels.forEach((l, i) => {
    const t = i * frameS;
    if (l >= threshold) {
      if (cur && t - cur.end <= joinS) { cur.end = t + frameS; cur.peak = Math.max(cur.peak, l); }
      else { if (cur) out.push(cur); cur = { start: t, end: t + frameS, peak: l }; }
      quiet = 0;
    } else quiet++;
  });
  if (cur) out.push(cur);
  return out.filter((b) => b.end - b.start >= minS);
}

/** A threshold that follows the room: a little above its quiet floor, never below a minimum. */
export const voiceThreshold = (floor: number): number => Math.max(0.02, floor * 3);

// ── Følg lysene: follow the lights (the older child's) ────────────

/** Traditional tunes, public domain, as MIDI notes in the PSS-A50's middle (C4 = 60). */
export const SONGS: Readonly<Record<string, readonly number[]>> = {
  // "Lisa gikk til skolen" (the tune of "Mary Had a Little Lamb").
  lisa: [64, 62, 60, 62, 64, 64, 64, 62, 62, 62, 64, 67, 67, 64, 62, 60, 62, 64, 64, 64, 64, 62, 62, 64, 62, 60],
  // "Bæ, bæ, lille lam" (the tune of "Twinkle, Twinkle").
  lam: [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60],
  // "Fader Jakob".
  jakob: [60, 62, 64, 60, 60, 62, 64, 60, 64, 65, 67, 64, 65, 67],
};

/** After a key: the next position in the song. A wrong key is just a note; it never goes back. */
export const followStep = (song: readonly number[], at: number, note: number): number =>
  at < song.length && song[at] === note ? at + 1 : at;

// ── shared ────────────────────────────────────────────────────────

export interface LayerHit { step: number; bank: Bank; index: number; velocity: number }
