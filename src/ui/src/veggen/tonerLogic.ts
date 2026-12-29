/**
 * The rules of "Treff tonen" (toner.ts), pure, so tonerLogic.test.ts drives them under node: a tune
 * laid out in seconds, which tone her voice is on, what she has hit, and how late her voice comes.
 *
 * Kind by design (docs/research/45-singstar-karaoke.md §6): any octave counts, near enough counts,
 * part of a tone is enough, and a tone too short to sing on purpose is not asked for. What she did
 * not hit is only pale: it is never counted.
 */
import { chordAt, stepOf, type ChordStep } from "../songs.ts";
import type { Sang } from "./tonerSanger.ts";

export const NAVN = ["do", "re", "mi", "fa", "so", "la", "ti"] as const;

export interface Tone {
  /** When it starts and how long it is, in seconds of the tune. */
  t: number; d: number;
  midi: number;
  /** do, re, mi: 0 to 6. */
  step: number;
  phrase: number;
  /** In the last line: these are gold. */
  gold: boolean;
  /** Long enough to be sung on purpose. A shorter one is drawn, and is no task. */
  counts: boolean;
}
export interface Linje { from: number; to: number; t0: number; t1: number }
/** One stroke of the band's clock. */
export interface Slag { t: number; /** Which beat of the bar, 0 first. */ beat: number; round: number; chord: ChordStep; /** Semitones up in this round. */ up: number; /** The bar between two rounds. */ gap: boolean }
export interface Tune {
  sang: Sang;
  tones: readonly Tone[];
  lines: readonly Linje[];
  beats: readonly Slag[];
  /** Seconds of a beat; the first tone's time; when all is over. */
  beatS: number; start: number; end: number;
  low: number; high: number;
  /** From when "do" is where, in semitones up. */
  keys: readonly { t: number; up: number }[];
}

/** A tone shorter than this is over before a child has found it. */
const SHORT_S = 0.28;
/** Each round after the first is a whole tone higher: the lift every pop song has. */
const LIFT = 2;
/** Tunes are short. As many rounds as make about half a minute. */
export const roundsOf = (once: number): number => (once < 13 ? 3 : once < 26 ? 2 : 1);

export function tuneOf(sang: Sang): Tune {
  const s = sang.song, eighth = 60 / s.bpm / s.beatUnits, beatS = 60 / s.bpm, bar = s.beats * beatS, once = s.length * eighth;
  const rounds = roundsOf(once);
  // Counted in by at least four beats and about two seconds and a half: time to find the first tone.
  const inBeats = Math.max(1, Math.ceil(Math.max(4, 2.5 / beatS) / s.beats)) * s.beats, start = inBeats * beatS;
  const tones: Tone[] = [], lines: Linje[] = [], beats: Slag[] = [], keys = [{ t: 0, up: 0 }];
  for (let i = 0; i < inBeats; i++) beats.push({ t: i * beatS, beat: i % s.beats, round: -1, chord: 1, up: 0, gap: false });
  for (let r = 0; r < rounds; r++) {
    const from = start + r * (once + bar), up = r * LIFT;
    if (r) {
      keys.push({ t: from - bar, up });
      // The bar between: the chord that leads into the new key.
      for (let i = 0; i < s.beats; i++) beats.push({ t: from - bar + i * beatS, beat: i, round: r, chord: 5, up, gap: true });
    }
    for (let k = 0; k * beatS < once - 1e-6; k++) beats.push({ t: from + k * beatS, beat: k % s.beats, round: r, chord: chordAt(s, k * s.beatUnits), up, gap: false });
    s.phrases.forEach((p, at) => {
      const first = tones.length;
      for (let i = p.from; i < p.to; i++) {
        const n = s.notes[i], d = n.len * eighth;
        tones.push({ t: from + n.pos * eighth, d, midi: n.midi + up, step: stepOf(n.pad).step, phrase: lines.length, gold: r === rounds - 1 && at === s.phrases.length - 1, counts: d >= SHORT_S });
      }
      const last = tones.at(-1)!;
      lines.push({ from: first, to: tones.length, t0: tones[first].t, t1: last.t + last.d });
    });
  }
  const midis = tones.map((x) => x.midi);
  return { sang, tones, lines, beats, beatS, start, end: tones.at(-1)!.t + tones.at(-1)!.d, low: Math.min(...midis), high: Math.max(...midis), keys };
}

/** How far a voice is from a tone, in semitones, in whichever octave she sings: -6 to 6. */
export function offBy(midi: number, target: number): number {
  const d = (((midi - target) % 12) + 12) % 12;
  return d > 6 ? d - 12 : d;
}

/** The two ways to play. A child who sings well enough is about a semitone off (note 45 §6). */
export const LETT = 2.2, VANLIG = 1.25;

/** The tone at `t`, or the next one to come; -1 after the last. */
export function toneAt(tones: readonly Tone[], t: number): number {
  let lo = 0, hi = tones.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tones[m].t + tones[m].d > t) hi = m; else lo = m + 1; }
  return lo < tones.length ? lo : -1;
}

/** Part of a tone that lights it, and the least. */
const PART = 0.4, LEAST_S = 0.12;
/** The pitch finder says nothing for a moment in the middle of a tone: that is not a gap. */
const HOLE_S = 0.14;
/** The first try at how late her voice is heard: the microphone, the window the pitch is read from, and she. */
export const LAG_S = 0.12, LAG_MAX = 0.36;

export interface Stripe { from: number; to: number; who: number }

/** One tune while it is sung. */
export class Take {
  readonly tune: Tune;
  /** How near is near enough, in semitones. */
  tol: number;
  /** Painted parts of each tone, in seconds of the tune. */
  readonly stripes: Stripe[][];
  /** Seconds hit in each tone, by either voice. */
  readonly #hit: number[];
  readonly #lit: boolean[];
  #row = 0;
  /** The most tones in a row. */
  best = 0;
  row = 0;
  constructor(tune: Tune, tol = LETT) {
    this.tune = tune; this.tol = tol;
    this.stripes = tune.tones.map(() => []);
    this.#hit = tune.tones.map(() => 0);
    this.#lit = tune.tones.map(() => false);
  }
  lit(i: number): boolean { return this.#lit[i]; }
  /**
   * What the microphones sing now (MIDI, or null), `dt` seconds of it, at `t`: the time in the tune
   * it was meant for. Returns the tone it lit, or -1.
   */
  hear(t: number, dt: number, voices: readonly (number | null)[]): number {
    const tones = this.tune.tones, i = toneAt(tones, t), n = tones[i];
    // A row ends when a tone went by that could have been hit.
    for (; this.#row < tones.length && tones[this.#row].t + tones[this.#row].d + HOLE_S < t; this.#row++) if (tones[this.#row].counts && !this.#lit[this.#row]) this.row = 0;
    if (!n || t < n.t) return -1;
    let any = 0;
    voices.forEach((v, who) => {
      if (v === null || Math.abs(offBy(v, n.midi)) > this.tol) return;
      const from = Math.max(n.t, t - dt), of = this.stripes[i], was = of.findLast((s) => s.who === who);
      if (was && from - was.to <= HOLE_S) { any = Math.max(any, t - was.to); was.to = t; }
      else { any = Math.max(any, t - from); of.push({ from, to: t, who }); }
    });
    if (!any) return -1;
    this.#hit[i] += any;
    if (this.#lit[i] || this.#hit[i] < Math.max(LEAST_S, n.d * PART)) return -1;
    this.#lit[i] = true;
    if (n.counts) { this.row++; this.best = Math.max(this.best, this.row); }
    return i;
  }
  /** Tones hit, of those that count. */
  get count(): number { return this.tune.tones.filter((n, i) => n.counts && this.#lit[i]).length; }
  get total(): number { return this.tune.tones.filter((n) => n.counts).length; }
  /** How much of a line is hit, 0..1. */
  line(k: number): number {
    const { from, to } = this.tune.lines[k];
    let all = 0, hit = 0;
    for (let i = from; i < to; i++) if (this.tune.tones[i].counts) { all++; if (this.#lit[i]) hit++; }
    return all ? hit / all : 0;
  }
}
/** A line's lamp is lit by half of its tones. */
export const LINE_LIT = 0.5;

/**
 * How late her voice is heard, learnt while she sings. For each line, every delay is tried on what
 * she sang: the one that puts most of it on the tones is the likely one. It moves a little at a time,
 * so one strange line does not throw it.
 */
export class Lag {
  value: number;
  #heard: { e: number; midi: number }[] = [];
  constructor(value = LAG_S) { this.value = Math.max(0, Math.min(LAG_MAX, value)); }
  hear(e: number, midi: number | null): void { if (midi !== null) this.#heard.push({ e, midi }); }
  /** A line is over. */
  learn(tones: readonly Tone[]): number {
    const all = this.#heard;
    this.#heard = [];
    // Under two seconds of singing says too little; nor does a line on one single tone say anything.
    if (all.length < 60) return this.value;
    const fit = (lag: number) => all.reduce((n, h) => { const t = h.e - lag, i = toneAt(tones, t); return n + (i >= 0 && t >= tones[i].t && Math.abs(offBy(h.midi, tones[i].midi)) < 1 ? 1 : 0); }, 0);
    const tries = Array.from({ length: 19 }, (_, k) => k * 0.02).map((lag) => ({ lag, n: fit(lag) }));
    const top = Math.max(...tries.map((x) => x.n)), low = Math.min(...tries.map((x) => x.n));
    if (top < all.length * 0.4 || top - low < all.length * 0.08) return this.value;
    const good = tries.filter((x) => x.n >= top - all.length * 0.01), want = good.reduce((s, x) => s + x.lag, 0) / good.length;
    this.value = Math.max(0, Math.min(LAG_MAX, this.value + Math.max(-0.04, Math.min(0.04, (want - this.value) * 0.5))));
    return this.value;
  }
}

/** What stands on the last picture: what she did. */
export function sagt(k: Pick<Take, "count" | "total" | "best">, singers: number): { head: string; more: string } {
  const who = singers > 1 ? "Dere" : "Du";
  if (!k.count) return { head: "Takk for sangen!", more: "Trykk på Lett, eller slå på melodien, og prøv en gang til." };
  const head = k.count === k.total ? `${who} traff alle tonene!` : k.count === 1 ? `${who} traff én tone!` : `${who} traff ${k.count} toner!`;
  return { head, more: k.best >= 3 ? `Lengste rekke: ${k.best} toner på rad.` : "" };
}
/** After a line: a word when it went well, and nothing when it did not. */
export function ros(part: number, n: number): string | null {
  return part >= 0.99 ? ["Hele linja!", "Alle sammen!", "Rett på!"][n % 3] : part >= 0.75 ? ["Nydelig!", "Så fint!", "Det svinger!"][n % 3] : null;
}
