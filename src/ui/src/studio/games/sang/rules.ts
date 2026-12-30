/**
 * "Sangstjerner", the rules, pure, so rules.test.ts drives them under node: which line is on the
 * screen, what of it was sung, how late the voice comes, and the stars.
 *
 * It counts sung TIME in a line, not notes: in a fast song nearly every note is shorter than a child
 * needs to find it, but the line as a whole can be sung. Any octave counts, near enough counts, and
 * about half of a line is a whole one. What was not hit is never counted.
 */
import { offBy } from "../../../veggen/tonerLogic.ts";

/** As the server sends them (src/server/notes.ts), in seconds of the record. */
export interface Note { t: number; d: number; midi: number; text: string; gold: boolean; tone: boolean }
export interface Line { t: number; text: string; notes: readonly Note[] }

/** How near is near enough, in semitones. His; and her two (tonerLogic.ts). */
export const NEAR_HIS = 3;

const endOf = (l: Line): number => { const n = l.notes[l.notes.length - 1]; return n.t + n.d; };

// ── which line ────────────────────────────────────────────────────────
/** The next line comes this long after the last tone, or a breath before its own first one. */
const TURN_S = 0.25, BREATH_S = 0.05;
/** A rest is one that has something to count; a long one can be jumped over (src/server/sang.ts lands 4 s before). */
export const REST_S = 2.5, LONG_S = 10;

export interface Place {
  /** The line on the screen; -1 when the last one is sung. */
  i: number;
  /** Seconds until its first tone, 0 when it is on. */
  wait: number;
  /** 3, 2, 1 after a rest, else 0. */
  count: number;
  /** Worth jumping over. */
  long: boolean;
}
export function placeAt(lines: readonly Line[], e: number): Place {
  let i = 0;
  while (i < lines.length && e >= Math.min(endOf(lines[i]) + TURN_S, Math.max(endOf(lines[i]), (lines[i + 1]?.t ?? Infinity) - BREATH_S))) i++;
  if (i >= lines.length) return { i: -1, wait: Infinity, count: 0, long: false };
  const wait = Math.max(0, lines[i].t - e), rest = lines[i].t - (i ? endOf(lines[i - 1]) : 0);
  return { i, wait, count: rest >= REST_S && wait > 0 && wait <= 3 ? Math.ceil(wait) : 0, long: wait > LONG_S };
}
/** The tone that is on, or the last one that was: what the words light up to. -1 before the first. */
export function noteAt(l: Line, e: number): number {
  let k = -1;
  while (k + 1 < l.notes.length && l.notes[k + 1].t <= e) k++;
  return k;
}

/** Somebody is meant to sing about now: a tone is on, was just now, or comes at once. In between, the microphone hears only the room. */
const AFTER_S = 0.5, BEFORE_S = 0.2;
export const sungAt = (lines: readonly Line[], t: number): boolean => lines.some((l) => l.t - BEFORE_S <= t && endOf(l) + AFTER_S > t && l.notes.some((n) => n.t - BEFORE_S <= t && n.t + n.d + AFTER_S > t));

// ── what was sung ─────────────────────────────────────────────────────
/** A tone counts this much before and after itself: a voice slides, and is read from a window as long as this. */
const SMEAR_S = 0.09;
/** The pitch finder says nothing for a moment in the middle of a tone: that is not a gap. */
const HOLE_S = 0.14;
/** This much of a line is all of it. */
const WHOLE = 0.55;
/** A golden tone is worth two. */
const GOLD = 2;
/** The part of the whole song that lights each star. The first is for having sung at all. */
export const STARS = [0.06, 0.25, 0.45, 0.65, 0.85] as const;

/** A piece of voice, drawn where it was: on the tone, or `off` semitones from it. */
export interface Stripe { from: number; to: number; note: number; off: number; on: boolean }

interface Hit { i: number; k: number; off: number; far: number }

export class Take {
  readonly lines: readonly Line[];
  /** How near is near enough, in semitones. */
  near: number;
  /** For each line, what is painted. */
  readonly stripes: Stripe[][];
  readonly #hit: number[][];
  #last: { midi: number; t: number } | null = null;
  constructor(lines: readonly Line[], near: number) {
    this.lines = lines; this.near = near;
    this.stripes = lines.map(() => []);
    this.#hit = lines.map((l) => l.notes.map(() => 0));
  }
  /**
   * What the microphone sings now, `dt` seconds of it, at `t`: the time in the song it was meant for.
   * `midi` null: no clear tone; `voiced`: there is a voice all the same, and that is all a spoken word asks for.
   * Returns how far off it is, in semitones, 0 when it hits, or null when nothing is asked for.
   */
  hear(t: number, dt: number, midi: number | null, voiced: boolean): number | null {
    if (midi !== null) this.#last = { midi, t };
    else if (voiced && this.#last && t - this.#last.t >= 0 && t - this.#last.t < HOLE_S) midi = this.#last.midi;
    const best: Hit[] = [], near: Hit[] = [];
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
      if (l.t - SMEAR_S > t) break;
      if (endOf(l) + SMEAR_S < t) continue;
      l.notes.forEach((n, k) => {
        const far = Math.max(n.t - t, t - n.t - n.d, 0);
        if (far > SMEAR_S) return;
        const off = n.tone ? (midi === null ? null : offBy(midi, n.midi)) : voiced ? 0 : null;
        if (off === null) return;
        const x = { i, k, off, far };
        if (!near.length || far < near[0].far) near[0] = x;
        if (Math.abs(off) <= this.near && (!best.length || far < best[0].far)) best[0] = x;
      });
    }
    const x = best[0] ?? near[0];
    if (!x) return null;
    const on = best.length > 0, h = this.#hit[x.i], n = this.lines[x.i].notes[x.k];
    if (on) h[x.k] = Math.min(n.d, h[x.k] + dt);
    const all = this.stripes[x.i], was = all[all.length - 1], from = Math.max(n.t, t - dt), to = Math.min(n.t + n.d, t);
    if (to > from) {
      const same = was && was.note === x.k && was.on === on && from - was.to <= HOLE_S && (on || Math.abs(was.off - x.off) < 1);
      if (same) was.to = to; else all.push({ from, to, note: x.k, off: on ? 0 : x.off, on });
    }
    return on ? 0 : x.off;
  }
  /** Tone `k` of line `i` is lit: a good part of it was hit. */
  lit(i: number, k: number): boolean { return this.#hit[i][k] >= Math.min(0.25, this.lines[i].notes[k].d * 0.4); }
  /** How much of a line was sung, 0..1. */
  line(i: number): number {
    let all = 0, hit = 0;
    this.lines[i].notes.forEach((n, k) => { const w = n.gold ? GOLD : 1; all += n.d * w; hit += this.#hit[i][k] * w; });
    return all ? Math.min(1, hit / all / WHOLE) : 0;
  }
  /** Of the whole song, 0..1: each line by how long it is. */
  get score(): number {
    let all = 0, got = 0;
    this.lines.forEach((l, i) => { const w = l.notes.reduce((s, n) => s + n.d, 0); all += w; got += w * this.line(i); });
    return all ? got / all : 0;
  }
  get stars(): number { return starsOf(this.score); }
}
export const starsOf = (score: number): number => STARS.filter((s) => score >= s).length;
/** How far it is to each star, 0..1: they fill one after the other. */
export const starFill = (score: number, k: number): number => Math.max(0, Math.min(1, (score - (STARS[k - 1] ?? 0)) / (STARS[k] - (STARS[k - 1] ?? 0))));

// ── how late ──────────────────────────────────────────────────────────
/** The microphone, the window and the singer; and beside that, what the note file and the speaker are out by. */
export const LATE_S = 0.14, LATE_MIN = -0.25, LATE_MAX = 0.6;
/** What is learnt from: about two lines, and never less than this many looks. */
const LOOKS = 90, TRY_S = 0.025;

/**
 * How late the voice comes to the tones, learnt while the song goes. Every delay is tried on what was
 * just sung: the one that puts most of it near a tone is the likely one. It moves a little at a time.
 */
export class Late {
  value: number;
  #heard: { e: number; midi: number }[] = [];
  constructor(value = LATE_S) { this.value = Math.max(LATE_MIN, Math.min(LATE_MAX, Number.isFinite(value) ? value : LATE_S)); }
  hear(e: number, midi: number | null): void { if (midi !== null) this.#heard.push({ e, midi }); }
  /** After a line. */
  learn(lines: readonly Line[]): number {
    const all = this.#heard;
    if (all.length < LOOKS) return this.value;
    this.#heard = [];
    const from = all[0].e - 1, to = all[all.length - 1].e + 1, notes = lines.flatMap((l) => l.notes).filter((n) => n.tone && n.t + n.d > from && n.t < to);
    const fit = (late: number) => all.reduce((s, h) => { const t = h.e - late, n = notes.find((x) => t >= x.t && t < x.t + x.d); return s + (n && Math.abs(offBy(h.midi, n.midi)) < 1.2 ? 1 : 0); }, 0);
    const tries = Array.from({ length: Math.round((LATE_MAX - LATE_MIN) / TRY_S) + 1 }, (_, k) => { const late = LATE_MIN + k * TRY_S; return { late, n: fit(late) }; });
    const top = Math.max(...tries.map((x) => x.n)), low = Math.min(...tries.map((x) => x.n));
    // Somebody who sings beside the tones, or on one only, says nothing about the time.
    if (top < all.length * 0.4 || top - low < all.length * 0.12) return this.value;
    const good = tries.filter((x) => x.n >= top - all.length * 0.01), want = good.reduce((s, x) => s + x.late, 0) / good.length;
    this.value = Math.max(LATE_MIN, Math.min(LATE_MAX, this.value + Math.max(-0.06, Math.min(0.06, (want - this.value) * 0.6))));
    return this.value;
  }
}

// ── the shelf ─────────────────────────────────────────────────────────
/** Two rows of six on a page: all in sight, on twelve pads and nine digits. */
export const COLS = 6, PAGE = 12;
export const pagesOf = (n: number): number => Math.max(1, Math.ceil(n / PAGE));
/**
 * An arrow from the cover at `at` of `n`: past the last column or row the page turns. "tabs" over the
 * first row; null where there is nothing that way.
 */
export function stepOn(at: number, n: number, dir: "left" | "right" | "up" | "down"): number | "tabs" | null {
  const page = Math.floor(at / PAGE), k = at % PAGE, col = k % COLS, row = Math.floor(k / COLS), last = page + 1 >= pagesOf(n);
  const end = Math.min(n, (page + 1) * PAGE) - 1, next = (r: number, c: number) => Math.min(n - 1, (page + 1) * PAGE + r * COLS + c);
  if (dir === "up") return row ? at - COLS : "tabs";
  if (dir === "left") return col ? at - 1 : page ? at - PAGE + COLS - 1 : null;
  if (dir === "right") return col < COLS - 1 && at < end ? at + 1 : last ? null : Math.min(n - 1, (page + 1) * PAGE + row * COLS);
  // A short second row: down goes to its last one.
  if (row === 0 && end >= (page * PAGE) + COLS) return Math.min(end, at + COLS);
  return last ? null : next(0, col);
}
/** «Overrask meg»: one of these, not the one just sung, and rather one that has no stars yet. */
export function surprise(row: readonly number[], me: number, sung: (i: number) => boolean, rnd: () => number = Math.random): number {
  const others = row.filter((i) => i !== me), fresh = others.filter((i) => !sung(i)), from = fresh.length ? fresh : others.length ? others : row;
  return from[Math.floor(rnd() * from.length)] ?? -1;
}

// ── after ─────────────────────────────────────────────────────────────
/** After this song comes the next one on the shelf, and after the last the first. */
export const nextOf = (i: number, n: number): number => (n > 0 ? (i + 1) % n : -1);
/** The song is sung out: this long after the last tone the record stops, and the applause comes. */
export const OUT_S = 2.5;
/** What stands under the stars, for one who reads. What was done, and what the next star takes. */
export function sagt(score: number): { head: string; more: string } {
  const n = starsOf(score);
  if (!n) return { head: "Takk for sangen!", more: "Syng litt nærmere mikrofonen, så hører den deg bedre." };
  const head = n === 5 ? "Fem stjerner!" : n === 1 ? "Én stjerne!" : `${["", "", "To", "Tre", "Fire"][n]} stjerner!`;
  const need = n < 5 ? Math.max(1, Math.ceil((STARS[n] - score) * 100)) : 0;
  return { head, more: n === 5 ? "Du traff nesten alt." : `Du sang ${Math.round(score * 100)} av 100. ${need} til gir ${["", "den andre", "den tredje", "den fjerde", "den femte"][n]} stjernen.` };
}
/** After a line: a word when it went well, and nothing when it did not. */
export const ros = (part: number, n: number): string | null =>
  (part >= 0.95 ? ["Hele linja!", "Perfekt!", "Rett på!"][n % 3] : part >= 0.65 ? ["Nydelig!", "Så fint!", "Det svinger!"][n % 3] : null);
/** The microphone gives nothing at all, not even a hiss, for this long: its own button is off. */
export const MUTE_S = 3;
