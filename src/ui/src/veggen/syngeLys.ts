/**
 * "Lampene" in Synge, pure, so syngeLys.test.ts drives them under node: one lamp for each line of
 * the song, and it fills while she sings that line (docs/research/45-singstar-karaoke.md §3).
 *
 * It says only what is known. A line's start is known (LRC), her voice's loudness and pitch are
 * heard; whether she sings the right tune is not, so nothing here says so. A lamp that is not lit
 * is a lamp that is not lit: nothing goes out, nothing is counted against her, and listening is
 * allowed.
 */
import { sungOut, type Line } from "./syngeLogic.ts";

/** A line can be begun this much early, and sung this long after it should be over. */
const EARLY_S = 0.3, LATE_S = 0.5;
/** Lines closer than this are one breath, and one lamp. */
const BREATH_S = 1;
/** More lamps than this are too small to see: neighbours then share one. */
export const LAMPS_MAX = 40;
/** A quarter of the line is enough, but never less than this, nor more than that (seconds). */
const NEED = 0.25, NEED_MIN = 0.6, NEED_MAX = 2.5;
/** This many lit in a row light the wire between them. */
export const RUN = 4;
export const GOLD_MIN = 3, GOLD_MAX = 5;

export interface Lamp {
  /** When it can be filled, in seconds of the song. No moment belongs to two lamps. */
  parts: { from: number; to: number }[];
  /** Seconds of singing that light it. */
  need: number;
  /** A line that comes back: the song's own best one. */
  gold: boolean;
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The song's lamps, from its timed lines. None for a text without timing. */
export function lampsFor(lines: readonly Line[]): Lamp[] {
  const all = lines.filter((l) => l.t !== null).map((l) => ({ t: l.t!, text: l.text.trim() })).sort((a, b) => a.t - b.t);
  const sung: { from: number; to: number; at: number; texts: string[] }[] = [];
  all.forEach((l, i) => {
    if (!l.text) return;
    const next = all[i + 1]?.t ?? Infinity, to = Math.max(l.t, Math.min(l.t + sungOut(l.text) + LATE_S, next - EARLY_S)), was = sung.at(-1);
    if (was && l.t - was.at < BREATH_S) { was.to = to; was.texts.push(plain(l.text)); return; }
    sung.push({ from: Math.max(0, l.t - EARLY_S), to, at: l.t, texts: [plain(l.text)] });
  });
  const share = Math.max(1, Math.ceil(sung.length / LAMPS_MAX)), lamps: (Lamp & { texts: string[] })[] = [];
  for (let i = 0; i < sung.length; i += share) {
    const of = sung.slice(i, i + share), long = of.reduce((s, p) => s + p.to - p.from, 0);
    lamps.push({
      parts: of.map(({ from, to }) => ({ from, to })), gold: false, texts: of.flatMap((p) => p.texts),
      need: Math.min(long * 0.6, Math.max(NEED_MIN, Math.min(NEED_MAX, long * NEED))),
    });
  }
  for (const i of goldOf(lamps.map((l) => l.texts))) lamps[i].gold = true;
  return lamps.map(({ parts, need, gold }) => ({ parts, need, gold }));
}

/** Which lamps are gold: those of the line that comes back most, and of the next one while they are few. */
function goldOf(texts: readonly string[][]): number[] {
  const where = new Map<string, number[]>();
  texts.forEach((ts, i) => { for (const t of new Set(ts)) if (t.length >= 8) where.set(t, [...(where.get(t) ?? []), i]); });
  const back = [...where.values()].filter((w) => w.length > 1).sort((a, b) => b.length - a.length || a[0] - b[0]);
  const gold = new Set<number>();
  for (const w of back) {
    if (gold.size >= GOLD_MIN) break;
    const left = w.filter((i) => !gold.has(i)), room = GOLD_MAX - gold.size;
    // Too many: spread over the song, the first and the last among them.
    const take = left.length <= room ? left : Array.from({ length: room }, (_, k) => left[room === 1 ? 0 : Math.round(k * (left.length - 1) / (room - 1))]);
    for (const i of take) gold.add(i);
  }
  // One or two alone say nothing about the song.
  return gold.size >= 2 ? [...gold] : [];
}

/** The lamp at `e` seconds: the one being sung, or the next one to come; -1 after the last. */
export function lampAt(lamps: readonly Lamp[], e: number): { i: number; on: boolean } {
  for (let i = 0; i < lamps.length; i++) {
    const p = lamps[i].parts;
    if (p.some((x) => e >= x.from && e < x.to)) return { i, on: true };
    if (e < p.at(-1)!.to) return { i, on: false };
  }
  return { i: -1, on: false };
}

/** What a microphone hears now: her voice in it (and not the record), how loud, how high. */
export interface Heard { sings: boolean; rms: number; hz: number | null }

/** Of two voices in two microphones the clearly louder one is meant (6 dB): the other microphone only overhears it. */
export function whoSings(mics: readonly Heard[]): boolean[] {
  const top = Math.max(0, ...mics.filter((m) => m.sings).map((m) => m.rms));
  return mics.map((m) => m.sings && m.rms * 2 >= top);
}

/** A tone is the same tone within this many semitones; a breath shorter than this does not end it. */
const SAME = 1.5, GAP_S = 0.15;
/** A voice has a tone. A drum in the microphone has none, and lights nothing. */
const TONE_S = 0.4;

/** One song's lamps while it is sung. */
export class Board {
  readonly lamps: Lamp[];
  /** Seconds sung in each lamp, for each of the two microphones. */
  readonly sung: [number, number][];
  /** The longest tone held, in seconds. */
  longest = 0;
  #tone = [0, 1].map(() => ({ from: 0, len: 0, gap: 0, since: Infinity }));
  constructor(lines: readonly Line[]) {
    this.lamps = lampsFor(lines);
    this.sung = this.lamps.map(() => [0, 0]);
  }
  /** How full lamp `i` is, 0..1. */
  fill(i: number): number { return Math.min(1, (this.sung[i][0] + this.sung[i][1]) / this.lamps[i].need); }
  lit(i: number): boolean { return this.fill(i) >= 1; }
  /** Whose lamp it is: the first microphone's, the second's, or both (each with a fourth or more of it). */
  whose(i: number): "a" | "b" | "ab" {
    const [a, b] = this.sung[i], s = a + b || 1;
    return b / s < 0.25 ? "a" : a / s < 0.25 ? "b" : "ab";
  }
  /** The wire from lamp `i` to the next one is lit: both are part of a run of lit ones. */
  wire(i: number): boolean {
    if (!this.lit(i) || i + 1 >= this.lamps.length || !this.lit(i + 1)) return false;
    let a = i, b = i + 1;
    while (a > 0 && this.lit(a - 1)) a--;
    while (b + 1 < this.lamps.length && this.lit(b + 1)) b++;
    return b - a + 1 >= RUN;
  }
  /** `dt` seconds more of the song, now at `e`. Returns the lamp that was lit by it, or -1. */
  hear(e: number, dt: number, mics: readonly Heard[]): number {
    const who = whoSings(mics.slice(0, 2)), at = lampAt(this.lamps, e), was = at.on && this.lit(at.i);
    who.forEach((sings, k) => {
      const m = mics[k], t = this.#tone[k];
      const same = sings && m.hz !== null && t.from > 0 && Math.abs(12 * Math.log2(m.hz / t.from)) <= SAME;
      if (same) { t.len += dt + t.gap; t.gap = 0; this.longest = Math.max(this.longest, t.len); }
      else if (sings && m.hz !== null) { t.from = m.hz; t.len = 0; t.gap = 0; }
      else if ((t.gap += dt) > GAP_S) { t.from = 0; t.len = 0; t.gap = 0; }
      t.since = m.hz !== null && sings ? 0 : t.since + dt;
      // The seconds of two who sing together are counted for each, and light it sooner: that is fine.
      if (at.on && sings && t.since < TONE_S) this.sung[at.i][k] += dt;
    });
    return at.on && !was && this.lit(at.i) ? at.i : -1;
  }
  get count(): number { return this.lamps.filter((_, i) => this.lit(i)).length; }
  get gold(): number { return this.lamps.filter((l, i) => l.gold && this.lit(i)).length; }
}

/** What the last picture says: what she did, and only that. Null when no lamp is lit: then nothing is said. */
export function told(b: Pick<Board, "count" | "gold" | "longest"> & { lamps: { length: number } }, singers: number): { head: string; more: string[] } | null {
  if (!b.count) return null;
  const who = singers > 1 ? "Dere" : "Du", lamps = (n: number) => (n === 1 ? "én lampe" : `${n} lamper`);
  const more: string[] = [];
  if (b.gold) more.push(b.gold === 1 ? "Én av dem er en gullstjerne." : `${b.gold} av dem er gullstjerner.`);
  if (b.longest >= 1.5) more.push(`Den lengste tonen varte i ${Math.round(b.longest)} sekunder.`);
  return { head: b.count === b.lamps.length ? `${who} tente alle lampene!` : `${who} tente ${lamps(b.count)}!`, more };
}
