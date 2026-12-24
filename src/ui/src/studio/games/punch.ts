/**
 * Snurr's rules, pure, so punch.test.ts drives them: which of the pads he holds are heard, where
 * in the record the sound is at any moment, and where it goes on when he lets go.
 *
 * Four columns, and further up is more (docs/research/24-pad-uses.md §9.2):
 *
 *   row          Hakk         Snu                 Dykk            Rom
 *   4, the top   1/8 beat     backwards           telephone       echoes that keep going
 *   3            1/4          the plug is pulled  wah on the beat a large hall
 *   2            1/2          an octave down      on and off      echo on the half beat
 *   1, nearest   one beat     scratch             under water     one echo
 *
 * Hakk and Snu move the needle, Dykk and Rom change what it plays. **The record itself never
 * stops**: it runs on unheard while the needle is somewhere else, so letting go is always the place
 * the song has come to ("slip"), to the sample. The picture draws `headAt`, and so does the sound
 * (bend.ts): the disc cannot disagree with the ear.
 *
 * Times are the audio clock's, in seconds. Positions are seconds into the record, and run on past
 * its end (it loops): `wrap` brings one back into the buffer.
 */

export type Col = 0 | 1 | 2 | 3;
export const HAKK = 0, SNU = 1, DYKK = 2, ROM = 3;
export const colOf = (pad: number): Col => (pad % 4) as Col;
/** 0 is the row nearest him. */
export const rowOf = (pad: number): number => pad >> 2;

/** How much of a beat Hakk repeats, by row. */
export const HAKK_BEATS = [1, 1 / 2, 1 / 4, 1 / 8] as const;
export const SNU_KINDS = ["scratch", "slow", "stop", "back"] as const;
export type SnuKind = (typeof SNU_KINDS)[number];
export const DYKK_KINDS = ["water", "gate", "wah", "phone"] as const;
export type DykkKind = (typeof DYKK_KINDS)[number];
export const ROM_KINDS = ["one", "half", "hall", "on"] as const;
export type RomKind = (typeof ROM_KINDS)[number];

export const mod = (x: number, n: number): number => ((x % n) + n) % n;

// ── which pads are heard ───────────────────────────────────────────

/** One press of a pad. `end` is when it stops being heard: never, while he holds it. */
export interface Push { readonly pad: number; readonly at: number; readonly tap: number; end: number }

/**
 * The pads he holds or has just tapped, by column. Columns add up; in one column the newest is
 * heard, and the one before it comes back if he still holds it. A tap is heard for one beat, so
 * tapping is a game too; a new press in its column ends it.
 */
export class Punches {
  readonly #cols: Push[][] = [[], [], [], []];

  /** The press heard in a column, or null. */
  top(c: Col): Push | null { return this.#cols[c].at(-1) ?? null; }
  get any(): boolean { return this.#cols.some((c) => c.length > 0); }
  has(pad: number): boolean { return this.#cols[colOf(pad)].some((p) => p.pad === pad); }

  press(pad: number, at: number, beat: number): Push {
    const c = colOf(pad), p: Push = { pad, at, tap: at + beat, end: Infinity };
    // What is only a tap's last bit is over; what he holds waits under the new one.
    this.#cols[c] = [...this.#cols[c].filter((q) => q.end === Infinity && q.pad !== pad), p];
    return p;
  }

  /** Let go: a tap is heard until its beat is over, a longer hold ends now, and one that waited under another is gone. */
  letGo(pad: number, at: number): void {
    const c = colOf(pad), col = this.#cols[c], p = col.find((q) => q.pad === pad && q.end === Infinity);
    if (!p) return;
    if (p === col.at(-1)) p.end = Math.max(at, p.tap);
    else this.#cols[c] = col.filter((q) => q !== p);
  }

  /** Drop what has ended by `t`. Returns the pads that did. */
  settle(t: number): number[] {
    const over: number[] = [];
    for (let c = 0; c < 4; c++) {
      over.push(...this.#cols[c].filter((p) => p.end <= t).map((p) => p.pad));
      this.#cols[c] = this.#cols[c].filter((p) => p.end > t);
    }
    return over;
  }

  /** Everything let go and nothing ringing on: the cable, the page, the game. */
  clear(): number[] {
    const all = this.#cols.flat().map((p) => p.pad);
    for (let c = 0; c < 4; c++) this.#cols[c] = [];
    return all;
  }
}

// ── where the needle is ────────────────────────────────────────────

/** The record as it runs: beat 0 sounded at `t0`, it is `len` seconds round, whole bars. */
export interface Deck { readonly t0: number; readonly len: number; readonly beat: number }

/** Where the song is, heard or not: where he comes back to. */
export const slipAt = (d: Deck, t: number): number => t - d.t0;
export const wrap = (d: Deck, pos: number): number => mod(pos, d.len);

/** Hakk: `len` seconds of the record from `start`, over and over; the first time only `first` of it. */
export interface Cut { readonly at: number; readonly deck: Deck; readonly start: number; readonly len: number; readonly first: number }
/** Snu: what the needle does from `at`, starting at `from`. */
export interface Turn { readonly at: number; readonly deck: Deck; readonly kind: SnuKind; readonly from: number }
export interface Head { readonly deck: Deck; readonly cut: Cut | null; readonly turn: Turn | null }

/** Hitting this little before the beat is hitting on it. */
export const EARLY_S = 0.07;

/**
 * The last whole beat, or the part of it that sounds most, from the moment he hits. It starts
 * under his hand; the first round of the two long ones is cut short at the record's own beat, so
 * from then on it falls in time by itself (nobody of five has to hit in time).
 */
export function cutAt(d: Deck, at: number, beats: number, loud: (from: number, len: number) => number): Cut {
  const last = (Math.floor(slipAt(d, at) / d.beat + 1e-6) - 1) * d.beat, len = beats * d.beat, n = Math.round(1 / beats);
  let best = 0, top = -1;
  for (let k = 0; k < n; k++) {
    // On the beat, unless another part of it is clearly louder: a repeated silence is a dead pad.
    const l = loud(last + k * len, len) * (k ? 1 : 1.4);
    if (l > top) { top = l; best = k; }
  }
  const left = len - mod(slipAt(d, at), len);
  return { at, deck: d, start: last + best * len, len, first: beats >= 0.5 && left >= EARLY_S ? left : len };
}

export function turnAt(d: Deck, at: number, kind: SnuKind, loud: (from: number, len: number) => number): Turn {
  // A scratch needs an attack to go over: the last beat's.
  const from = kind === "scratch" ? cutAt(d, at, 1 / 4, loud).start : slipAt(d, at);
  return { at, deck: d, kind, from };
}

/** How long the record takes to stop with the plug pulled. */
export const STOP_S = 0.8;
/** How far it still gets, `u` seconds after: its speed falls evenly to nothing. */
export const runDown = (u: number): number => { const x = Math.min(Math.max(0, u), STOP_S); return x - (x * x) / (2 * STOP_S); };
export const stopRate = (u: number): number => Math.max(0, 1 - Math.max(0, u) / STOP_S);

/** Down to half speed, with a short sweep on the way. */
export const SLOW_S = 0.14, SLOW = 0.5;
export function slowDown(u: number): number {
  const x = Math.min(Math.max(0, u), SLOW_S);
  return x - ((1 - SLOW) * x * x) / (2 * SLOW_S) + SLOW * Math.max(0, u - SLOW_S);
}

/** A push forward and back again, `t` seconds in all and `far` seconds of the record long. */
export interface Stroke { readonly t: number; readonly far: number }
/** The hand's speed at its fastest, against the record's own. */
const HAND = 2.2;
const stroke = (t: number): Stroke => ({ t, far: Math.min(0.32, (HAND * t) / Math.PI) });
/** One long and two short, a beat in all; with a Hakk held too, as fast as that. */
export function strokes(beat: number, cut: Cut | null): Stroke[] {
  return cut ? [stroke(Math.min(cut.len, beat / 2))] : [stroke(beat / 2), stroke(beat / 4), stroke(beat / 4)];
}
/** How far forward the hand is, `u` seconds into its strokes. */
export function handAt(u: number, ss: readonly Stroke[]): number {
  let x = mod(u, ss.reduce((a, s) => a + s.t, 0));
  for (const s of ss) {
    if (x < s.t) return (s.far * (1 - Math.cos((2 * Math.PI * x) / s.t))) / 2;
    x -= s.t;
  }
  return 0;
}

/** How far into the bit Hakk repeats, at `t`. */
export function cutPhase(c: Cut, t: number): number {
  const u = Math.max(0, t - c.at);
  return u < c.first ? u : mod(u - c.first, c.len);
}

/**
 * Where the needle is at `t`, in seconds into the record. With both: Snu turns the bit Hakk
 * repeats, from when the second of them was pressed (so a hit is always heard, also on a record
 * that has stopped).
 */
export function headAt(h: Head, t: number): number {
  const { cut, turn } = h;
  if (!turn) return cut ? cut.start + cutPhase(cut, t) : slipAt(h.deck, t);
  const at = cut ? Math.max(cut.at, turn.at) : turn.at, u = Math.max(0, t - at);
  if (turn.kind === "scratch") return (cut ? cut.start : turn.from) + handAt(u, strokes(turn.deck.beat, cut));
  const go = turn.kind === "back" ? -u : turn.kind === "stop" ? runDown(u) : slowDown(u);
  return cut ? cut.start + mod(cutPhase(cut, at) + go, cut.len) : turn.from + go;
}

// ── bits of the record, as samples ─────────────────────────────────

/**
 * `n` samples from `from` that go round without a seam: the last `f` of them fade into the ones
 * before the first. The record itself goes round too, so any `from` will do.
 */
export function loopOf(src: Float32Array, from: number, n: number, f: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n), N = src.length, k = Math.min(f, n >> 1);
  for (let i = 0; i < n; i++) out[i] = src[mod(from + i, N)];
  for (let i = 0; i < k; i++) {
    const w = (i + 1) / (k + 1);
    out[n - k + i] = out[n - k + i] * (1 - w) + src[mod(from - k + i, N)] * w;
  }
  return out;
}

export function backwards(src: Float32Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = src[src.length - 1 - i];
  return out;
}

/**
 * What the strokes sound like, once round. Loud as the hand is fast, as under a real needle: so it
 * is silent where the hand turns, and going round has no seam.
 */
export function scratchOf(src: Float32Array, rate: number, from: number, ss: readonly Stroke[]): Float32Array<ArrayBuffer> {
  const n = Math.round(ss.reduce((a, s) => a + s.t, 0) * rate), out = new Float32Array(n), N = src.length;
  let was = handAt(-1 / rate, ss);
  for (let i = 0; i < n; i++) {
    const y = handAt(i / rate, ss), speed = Math.abs(y - was) * rate;
    was = y;
    const x = mod((from + y) * rate, N), a = Math.floor(x), w = x - a;
    out[i] = (src[a % N] * (1 - w) + src[(a + 1) % N] * w) * Math.min(1, speed / 0.7);
  }
  return out;
}

export function rms(src: Float32Array, from = 0, n = src.length): number {
  let s = 0;
  const N = src.length;
  for (let i = 0; i < n; i++) { const v = src[mod(from + i, N)]; s += v * v; }
  return n ? Math.sqrt(s / n) : 0;
}
