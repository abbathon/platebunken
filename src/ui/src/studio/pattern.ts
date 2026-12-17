/**
 * The beat he builds (plan §9): one bar of sixteen steps, shared by the looper and the step
 * grid. A hit he plays while the loop is on lands on the nearest step; a step tapped on the grid
 * is the same thing. Both draw from, and add to, this one pattern, so the grid always shows what
 * the loop plays.
 *
 * Also the arithmetic around it: the record's tempo (from the chop's tape) and a take of his own
 * track. All pure, so node:test can check them; maker.ts does the sound and the clock.
 */
import type { Bank } from "./midi.ts";
import { onsetStrength } from "./chop.ts";

export const STEPS = 16;
/** With no record to follow, a tempo that suits a four-year-old's tapping. */
export const DEFAULT_BPM = 100;

export interface StepHit { bank: Bank; index: number; velocity: number }

const key = (bank: Bank, index: number) => bank * 16 + index;

export class Pattern {
  #steps: Map<number, StepHit>[] = Array.from({ length: STEPS }, () => new Map());

  hitsAt(step: number): StepHit[] {
    return [...this.#steps[((step % STEPS) + STEPS) % STEPS].values()];
  }

  has(step: number, bank: Bank, index: number): boolean {
    return this.#steps[step].has(key(bank, index));
  }

  /** Put a hit on a step; the same sound already there is replaced (the newer velocity wins). */
  add(step: number, h: StepHit): void {
    this.#steps[step].set(key(h.bank, h.index), { ...h });
  }

  /** On if off, off if on. Returns whether it is on now. For the grid. */
  toggle(step: number, bank: Bank, index: number, velocity = 0.8): boolean {
    const m = this.#steps[step], k = key(bank, index);
    if (m.delete(k)) return false;
    m.set(k, { bank, index, velocity });
    return true;
  }

  /** The steps one sound plays on, as sixteen booleans. What the grid draws. */
  row(bank: Bank, index: number): boolean[] {
    return this.#steps.map((m) => m.has(key(bank, index)));
  }

  get empty(): boolean { return this.#steps.every((m) => m.size === 0); }

  clear(): void { for (const m of this.#steps) m.clear(); }
}

/**
 * Where in the bar a hit lands, `sinceBar` seconds after the bar began: the nearest step, and
 * whether that step is still ahead in this pass (rounded up). A hit rounded up has already
 * sounded live, so the loop must not play it again a few milliseconds later: `ahead` tells the
 * caller to skip that step once.
 */
export function quantize(sinceBar: number, stepS: number): { step: number; ahead: boolean } {
  const exact = sinceBar / stepS;
  const n = Math.round(exact);
  return { step: ((n % STEPS) + STEPS) % STEPS, ahead: n > exact };
}

export const stepSeconds = (bpm: number): number => 60 / bpm / 4;

/**
 * The record's tempo from a stretch of it, or null if it has no clear beat. Autocorrelation of
 * the onset strength over 70–180 bpm, folded into 80–160 so a slow ballad is not read at half
 * the speed anyone would clap to. Rounded to a whole bpm.
 */
export function estimateBpm(mono: Float32Array, rate: number): number | null {
  const s = onsetStrength(mono);
  if (s.length < 64) return null;
  const hopS = 256 / rate;
  let mean = 0;
  for (const x of s) mean += x;
  mean /= s.length;
  const c = Float32Array.from(s, (x) => x - mean);
  const lagOf = (bpm: number) => 60 / bpm / hopS;
  let best = 0, bestLag = 0, zero = 0;
  for (let i = 0; i < c.length; i++) zero += c[i] * c[i];
  if (zero <= 0) return null;
  for (let lag = Math.floor(lagOf(180)); lag <= Math.ceil(lagOf(70)); lag++) {
    let sum = 0;
    for (let i = lag; i < c.length; i++) sum += c[i] * c[i - lag];
    const r = sum / zero;
    if (r > best) { best = r; bestLag = lag; }
  }
  if (bestLag === 0 || best < 0.1) return null;
  // Refine to a fraction of a hop between the neighbours (parabolic), for whole-bpm accuracy.
  const at = (lag: number) => { let sum = 0; for (let i = lag; i < c.length; i++) sum += c[i] * c[i - lag]; return sum; };
  const a = at(bestLag - 1), b = at(bestLag), d = at(bestLag + 1);
  const shift = a - 2 * b + d === 0 ? 0 : (0.5 * (a - d)) / (a - 2 * b + d);
  let bpm = 60 / ((bestLag + shift) * hopS);
  while (bpm < 80) bpm *= 2;
  while (bpm > 160) bpm /= 2;
  return Math.round(bpm);
}

/** One thing he did, `t` seconds into a take. The shape the server stores (store/studio.ts). */
export type TakeEvent =
  | { t: number; k: "pad"; b: Bank; i: number; v: number }
  | { t: number; k: "key"; n: number; v: number; on: boolean };

/** A take is at most this long; then it stops by itself and is kept. */
export const TAKE_MAX_S = 180;
/**
 * Less than this is a slip, not a track: ● pressed while mashing. Kept, it would push one of
 * his real tracks off the shelf (TRACKS_KEPT), so it ends quietly and is not kept.
 */
export const TAKE_MIN_S = 3;
export const TAKE_MIN_SOUNDS = 4;
/** No hit of his for this long and a take finishes by itself: he pressed ● and walked away. */
export const TAKE_IDLE_S = 10;

/** His own track being recorded: what he plays, timed from when he pressed record. */
export class Take {
  readonly startedAt: number;
  #events: TakeEvent[] = [];
  #held = new Set<number>();

  constructor(now: number) {
    this.startedAt = now;
  }

  get events(): readonly TakeEvent[] { return this.#events; }
  /** Past its length: the caller stops it. */
  full(now: number): boolean { return now - this.startedAt >= TAKE_MAX_S; }
  /**
   * Time to finish by itself: full, or nothing of his for TAKE_IDLE_S since his last hit
   * (`lastHit`) or since ● if he has not played yet.
   */
  due(now: number, lastHit: number): boolean {
    return this.full(now) || now - Math.max(lastHit, this.startedAt) >= TAKE_IDLE_S;
  }

  pad(now: number, bank: Bank, index: number, velocity: number): void {
    this.#push({ t: this.#t(now), k: "pad", b: bank, i: index, v: round(velocity) });
  }

  key(now: number, note: number, velocity: number, on: boolean): void {
    // A key let go that was pressed before the take began is not part of it.
    if (!on && !this.#held.delete(note)) return;
    if (on) this.#held.add(note);
    this.#push({ t: this.#t(now), k: "key", n: note, v: round(velocity), on });
  }

  /**
   * The finished take, or null if it is too small to keep (TAKE_MIN_S, TAKE_MIN_SOUNDS). Keys
   * still held are let go at the end, so no note in a saved track can hang. The length runs to
   * the last sound plus a breath.
   */
  finish(now: number): { lengthS: number; events: TakeEvent[] } | null {
    const sounds = this.#events.filter((e) => e.k === "pad" || e.on).length;
    if (sounds < TAKE_MIN_SOUNDS) return null;
    const end = this.#t(now);
    // How long he recorded, not how long the track runs: four hits and a wait is a track.
    if (end < TAKE_MIN_S) return null;
    for (const n of this.#held) this.#events.push({ t: end, k: "key", n, v: 0, on: false });
    this.#held.clear();
    const last = this.#events[this.#events.length - 1].t;
    const lengthS = Math.min(TAKE_MAX_S, Math.max(0.5, Math.min(end, last + 2)));
    return { lengthS: round(lengthS), events: this.#events.map((e) => ({ ...e, t: Math.min(e.t, lengthS) })) };
  }

  #t(now: number): number { return round(Math.max(0, Math.min(TAKE_MAX_S, now - this.startedAt))); }
  #push(e: TakeEvent): void { this.#events.push(e); }
}

const round = (x: number) => Math.round(x * 1000) / 1000;
