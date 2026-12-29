/**
 * "Rop refrenget", the rules, pure, so rules.test.ts drives them under node: whether he shouts or it
 * is only his record in the microphone, when the count-in runs, and how the show grows.
 *
 * It knows that he shouts, never what or how well. A refrain he lets go by is a refrain that went
 * by: nothing goes out, nothing is counted against him, and the next one comes.
 */

/** One time he shouts (src/server/refrain.ts), in seconds of the song. */
export interface Call { t: number; end: number; at: number[] }

// ── the ear ───────────────────────────────────────────────────────────

/** Under this nothing is a shout, however quiet the record is. */
const LEAST = 0.05;
/** A shout is this many times what the record usually is in the microphone (the lower third: he may sing along half the time), or a bit over its loudest there. */
const OVER = 3, OVER_TOP = 1.5, OVER_MAX = 4;
/** The record is learnt in half seconds: this many before a shout is believed, and this many kept. */
const PART_S = 0.5, PARTS_MIN = 6, PARTS = 160;
/** The microphone hears the record a little after the feed has it. */
const FEED_S = 0.4;
/** A voice has a tone; a drum has none. This long after the last one it is still the same shout. */
const TONE_S = 0.35;

/**
 * His voice, or the record? The record leaks into the microphone, and in the refrain it has the
 * same words as he has. What it does not have is his distance: he stands at the microphone. So
 * between the refrains, where nobody is asked to sing, the ear learns how loud the record is in the
 * microphone for each step it is loud in the kiosk's own feed, and in a refrain it wants clearly
 * more than that, and a tone. It never learns in a refrain, or a long shout would become the room.
 */
export class Ear {
  #parts: number[] = [];
  #mic = 0; #rec = 0; #s = 0;
  #feeds: { v: number; left: number }[] = [];
  #tone = Infinity;
  /** What the microphone has to be over now. Infinity until the record is known. */
  bar = Infinity;

  /** `feed`: how loud the record is now, 0..1, or null without one; `call`: he is asked to shout. */
  hear(rms: number, hz: number | null, feed: number | null, call: boolean, dt: number): boolean {
    for (const f of this.#feeds) f.left -= dt;
    this.#feeds = this.#feeds.filter((f) => f.left > 0);
    if (feed !== null) this.#feeds.push({ v: feed, left: FEED_S });
    // Without a feed the record counts as always equally loud. A quiet passage says little: it is not learnt from.
    const rec = this.#feeds.length ? Math.max(...this.#feeds.map((f) => f.v)) : 1;
    if (!call) {
      this.#mic = Math.max(this.#mic, rms); this.#rec = Math.max(this.#rec, rec); this.#s += dt;
      if (this.#s >= PART_S) {
        if (this.#rec > 0.03) { this.#parts.push(this.#mic / this.#rec); if (this.#parts.length > PARTS) this.#parts.shift(); }
        this.#mic = this.#rec = this.#s = 0;
      }
    } else this.#mic = this.#rec = this.#s = 0;
    this.#tone = hz !== null ? 0 : this.#tone + dt;
    if (this.#parts.length < PARTS_MIN) { this.bar = Infinity; return false; }
    const s = [...this.#parts].sort((a, b) => a - b), usual = s[Math.floor(s.length * 0.35)], top = s[Math.floor(s.length * 0.9)];
    // The loudest there may be himself, singing along in the verse: it can raise the bar, but not out of his reach.
    this.bar = Math.max(LEAST, Math.min(Math.max(usual * OVER, top * OVER_TOP), usual * OVER_MAX) * rec);
    return rms > this.bar && this.#tone < TONE_S;
  }
  /** Another volume: what was learnt says nothing now. */
  forget(): void { this.#parts = []; this.#feeds = []; this.#mic = this.#rec = this.#s = 0; this.bar = Infinity; }
}

// ── the show ──────────────────────────────────────────────────────────

/** 3, 2, 1. Only after a rest this long: between two refrains in one breath there is nothing to count. */
export const COUNT_S = 3, REST_S = 2;
/** A shout may come this much before the refrain and after it. */
const EARLY_S = 0.3, LATE_S = 0.5;
/** Seconds of shouting that light a refrain, by its length; and what one hit on a pad is worth of it. */
const NEED = 0.2, NEED_MIN = 0.4, NEED_MAX = 1.1, HIT = 0.34;
/** What the stage can have (stage.ts draws them in this order). */
export const STEPS = 7;

export interface Moment {
  phase: "verse" | "count" | "call" | "over";
  /** The refrain that is on, or the next one; -1 after the last. */
  i: number;
  /** 3, 2, 1 in the count, else 0. */
  count: number;
  /** Seconds until that refrain. */
  wait: number;
}

export class Show {
  readonly calls: readonly Call[];
  /** Seconds shouted in each refrain. */
  readonly #sung: number[];
  constructor(calls: readonly Call[]) { this.calls = calls; this.#sung = calls.map(() => 0); }

  at(e: number): Moment {
    const i = this.calls.findIndex((c, k) => e < Math.min(c.end + LATE_S, (this.calls[k + 1]?.t ?? Infinity) - EARLY_S));
    if (i < 0) return { phase: "over", i, count: 0, wait: Infinity };
    const wait = this.calls[i].t - e, rest = this.calls[i].t - (this.calls[i - 1]?.end ?? -Infinity);
    if (wait <= EARLY_S) return { phase: "call", i, count: 0, wait: 0 };
    return wait <= COUNT_S && rest >= REST_S ? { phase: "count", i, count: Math.ceil(wait), wait } : { phase: "verse", i, count: 0, wait };
  }
  #need(i: number): number { const c = this.calls[i]; return Math.max(NEED_MIN, Math.min(NEED_MAX, (c.end - c.t) * NEED)); }
  /** How full refrain `i` is, 0..1. */
  fill(i: number): number { return i < 0 ? 0 : Math.min(1, this.#sung[i] / this.#need(i)); }
  lit(i: number): boolean { return this.fill(i) >= 1; }
  get count(): number { return this.calls.filter((_, i) => this.lit(i)).length; }
  /** How far the stage has come, 0..STEPS. A song with few refrains takes longer strides, so all of it can be seen. */
  get step(): number {
    const n = this.count;
    return this.calls.length >= STEPS ? Math.min(STEPS, n) : Math.min(STEPS, Math.ceil(n * STEPS / Math.max(1, this.calls.length)));
  }
  /** `s` seconds of shouting at `e`. Returns the refrain it lit, or -1. */
  shout(e: number, s: number): number {
    const m = this.at(e);
    if (m.phase !== "call") return -1;
    const was = this.lit(m.i);
    this.#sung[m.i] += s;
    return !was && this.lit(m.i) ? m.i : -1;
  }
  /** A pad, a key or Enter: three of them do what a shout does. */
  hit(e: number): number { const m = this.at(e); return m.phase === "call" ? this.shout(e, this.#need(m.i) * HIT) : -1; }
}

/** After this song comes the next one on his shelf, and after the last the first. */
export const nextOf = (i: number, n: number): number => (n > 0 ? (i + 1) % n : -1);
/** The record is stopped this long before the song's end, or his next track would begin under the cheers. */
export const END_S = 0.7;
export const isOver = (e: number, duration: number): boolean => duration > END_S && e >= duration - END_S;
