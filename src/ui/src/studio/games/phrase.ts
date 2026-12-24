/**
 * The last thing said, pure, so phrase.test.ts drives it under node.
 *
 * The heart of both voice rooms (his and hers): say something, press a creature, and it says it
 * (karaoke review, 2026-12-24: playing with the voices was as much fun as the singing, and every
 * press was silent). It is the microphone BEFORE any effect, so one sentence can be said by all of
 * them; from a moment before the gate opened, so the first sound of the first word is there; until
 * a short quiet. It lives in memory, one at a time, and goes nowhere: nothing is kept or sent.
 */

/** Kept from before the gate opened. */
export const BEFORE_S = 0.3;
/** This much quiet ends it; the longest it gets; under this it was a click, not a word. */
export const QUIET_S = 0.6, LONGEST_S = 8, SHORTEST_S = 0.3;

export class PhraseTape {
  readonly #rate: number;
  #before: Float32Array[] = [];
  #taking: Float32Array[] | null = null;
  #loudS = 0;
  #quietS = 0;
  /** The last sentence, or null when nothing has been said yet. */
  last: Float32Array | null = null;

  constructor(rate: number) { this.#rate = rate; }

  /** A sentence is being taken in right now. */
  get taking(): boolean { return this.#taking !== null; }

  /**
   * The next piece of the microphone, and whether the voice is in it. True when a new sentence is
   * ready in `last`.
   */
  push(x: Float32Array, voice: boolean): boolean {
    const s = x.length / this.#rate;
    if (!this.#taking) {
      this.#before.push(x);
      let have = this.#before.reduce((n, b) => n + b.length, 0);
      while (this.#before.length > 1 && have - this.#before[0].length >= BEFORE_S * this.#rate) have -= this.#before.shift()!.length;
      if (!voice) return false;
      this.#taking = this.#before; this.#before = [];
      this.#loudS = s; this.#quietS = 0;
      return false;
    }
    this.#taking.push(x);
    if (voice) { this.#loudS += s; this.#quietS = 0; } else this.#quietS += s;
    const long = this.#taking.reduce((n, b) => n + b.length, 0) / this.#rate;
    if (this.#quietS < QUIET_S && long < LONGEST_S) return false;
    return this.#done();
  }

  /** What was being taken in is dropped (a creature speaks now: its voice is not a new sentence). */
  drop(): void { this.#taking = null; this.#before = []; }

  #done(): boolean {
    const parts = this.#taking!, loud = this.#loudS, quiet = this.#quietS;
    this.drop();
    if (loud < SHORTEST_S) return false;
    const n = parts.reduce((k, b) => k + b.length, 0);
    // The quiet that ended it goes, but for a breath of it: the end of a word is softer than the gate.
    const len = Math.max(1, n - Math.floor(Math.max(0, quiet - 0.2) * this.#rate));
    const out = new Float32Array(len);
    let o = 0;
    for (const b of parts) { if (o >= len) break; out.set(b.subarray(0, Math.min(b.length, len - o)), o); o += b.length; }
    this.last = level(fromFirstSound(out, this.#rate), this.#rate);
    return true;
  }
}

/**
 * From just before the first sound. What was kept from before the gate opened is mostly silence, and
 * a creature that waits a third of a second before it answers seems not to have heard him. A soft
 * consonant is far under the loudest vowel, so the bar is low, and a little is left in front of it.
 */
const FIRST = 0.06, LEAD_S = 0.03;
export function fromFirstSound(x: Float32Array, rate: number): Float32Array {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const i = x.findIndex((v) => Math.abs(v) >= top * FIRST);
  return top > 0 && i > 0 ? x.slice(Math.max(0, i - Math.floor(LEAD_S * rate))) : x;
}

/** Evened to one loudness, a whisper lifted at most this much, with soft ends. */
const PEAK = 0.7, LIFT_MAX = 5;
export function level(x: Float32Array, rate: number): Float32Array {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const g = top > 0 ? Math.min(LIFT_MAX, PEAK / top) : 1, fade = Math.min(x.length >> 1, Math.floor(0.012 * rate));
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, (i + 1) / fade, (x.length - i) / fade);
  return x;
}

export const backwards = (x: Float32Array): Float32Array => Float32Array.from(x).reverse();

/**
 * Nothing said yet: a creature still answers, with a babble of its own ("ba-da?"), so no press is
 * ever silent. Two soft syllables with a voice's overtones, the second going up like a question.
 */
export function babble(rate: number): Float32Array {
  const n = Math.floor(rate * 0.62), x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, two = t > 0.27, u = two ? (t - 0.27) / 0.35 : t / 0.24;
    if (u < 0 || u > 1) continue;
    const hz = two ? 235 + 95 * u : 250 - 30 * u;
    ph += (2 * Math.PI * hz) / rate;
    const open = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7;
    // "a" with a mouth that opens: the overtones near 700 and 1150 Hz grow with it.
    let v = 0;
    for (let k = 1; k <= 9; k++) { const f = k * hz; v += (Math.exp(-(((f - 700) / 330) ** 2)) + 0.7 * Math.exp(-(((f - 1150) / 300) ** 2)) + (k === 1 ? 0.5 : 0.05)) * Math.sin(ph * k); }
    x[i] = v * open * 0.4;
  }
  return level(x, rate);
}
