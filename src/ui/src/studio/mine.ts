/**
 * His own sounds, the rules, pure, so mine.test.ts drives them (docs/research/24-pad-uses.md §9.1).
 *
 * The kit with the microphone on its sleeve has sixteen sleeping creatures. With the microphone on
 * he holds a pad, makes a noise and lets go: that creature wakes and says it, from then on.
 *
 *                       hit                                   held
 *   empty, mic off      its own pip, and the microphone asks  the same
 *   empty, mic on       a tap records nothing: pip            records, 3 s at most; said as he lets go
 *   full,  mic off      plays                                 plays
 *   full,  mic on       plays                                 after 0.4 s records over it; what it
 *                                                             had stays when he said nothing
 *
 * No press is ever silent, and nothing is recorded with the microphone off. Each pad he holds has a
 * recording of its own. Nothing answers by itself while a pad listens, or it would be in that
 * recording: the answers wait, and come one after another.
 *
 * Here: which pad records (`MineHands`), what is kept of it (`cut`), and getting it to the server
 * (`SaveQueue`). The sound and the clock are mineKit.ts, the picture mineFaces.ts.
 */
import { normalise, render } from "./chop.ts";
import { BRIDGE_MS, PadHolds } from "./holds.ts";
import { OPEN_OVER, VOICE_MIN } from "./roomLevel.ts";

export const MINE = "mine";
/** The longest sound a pad keeps. */
export const MAX_S = 3;
/** An empty pad held shorter than this was a tap. */
export const TAP_MS = 250;
/** A full pad is recorded over only after this long: a firm hit must not cost him his sound. */
export const OVER_MS = 400;
/** He lets go before the word is out, at this age: it is finished, but for no longer than this. */
export const AFTER_MS = 350;

// ── which pad records ───────────────────────────────────────────────

export interface MineTable {
  /** The pad has a sound. */
  full(i: number): boolean;
  /** The microphone is on. */
  mic(): boolean;
  /** He is heard right now. */
  speaking(): boolean;
  play(i: number, velocity: number): void;
  /** The empty pad's own little sound. */
  pip(i: number, velocity: number): void;
  /** The microphone is what is missing: its picture says so. */
  ask(): void;
  /** Pad i records from now (and from a moment before). */
  listen(i: number): void;
  /** Three seconds: no more goes in. */
  enough(i: number): void;
  /** He let go `ago` ms ago. Keep what he said; false when he said nothing. */
  keep(i: number, ago: number): boolean;
  /** It ended with nothing to keep, on purpose (a tap) or not (the microphone went). */
  forget(i: number): void;
  /** Say these, one after another: a new sound, the old one, or a pip. */
  answer(pads: number[]): void;
}

interface Recording { since: number; up: number | null; over: boolean; enough: boolean; ended: boolean }

export class MineHands {
  readonly #t: MineTable;
  readonly #holds = new PadHolds();
  /** The pads his hand is on now; `#holds` keeps one a moment longer (NOTE REPEAT). */
  readonly #down = new Set<number>();
  readonly #rec = new Map<number, Recording>();
  #answers: number[] = [];

  constructor(t: MineTable) { this.#t = t; }

  /** Something is held or being recorded: `tick` has work to do. */
  get busy(): boolean { return this.#rec.size > 0 || this.#holds.held.length > 0; }
  get listening(): number[] { return [...this.#rec.keys()]; }

  /** Pressed. True when it was a hit (it sounded), false when it began or went on with a recording. */
  down(i: number, now: number, velocity = 0.85): boolean {
    const r = this.#rec.get(i);
    if (r && r.up !== null && now - r.up >= BRIDGE_MS) this.#finish(i, r, now);   // the last word was still ringing out
    this.#down.add(i);
    this.#holds.down(i, now);
    if (this.#rec.has(i)) { r!.up = null; return false; }
    if (this.#t.full(i)) { this.#t.play(i, velocity); return true; }
    if (this.#t.mic()) { this.#listen(i, now, false); return false; }
    this.#t.pip(i, velocity);
    this.#t.ask();
    return true;
  }
  /** Bearing down on it: still held. */
  press(i: number, now: number): void { this.#holds.press(i, now); }
  up(i: number, now: number): void {
    this.#down.delete(i);
    this.#holds.up(i, now);
    const r = this.#rec.get(i);
    if (r && r.up === null) r.up = now;
  }

  /** Every 30 ms or so while `busy`. */
  tick(now: number): void {
    for (const i of this.#holds.tick(now)) {
      this.#down.delete(i);
      const r = this.#rec.get(i);
      if (r) { r.ended = true; r.up ??= now; }
    }
    for (const [i, r] of [...this.#rec]) {
      if (!this.#t.mic()) { this.#rec.delete(i); this.#t.forget(i); continue; }
      if (!r.enough && now - r.since >= MAX_S * 1000) { r.enough = true; this.#t.enough(i); }
      if (r.ended && (r.enough || this.#tap(r) || !this.#t.speaking() || now - r.up! >= AFTER_MS)) this.#finish(i, r, now);
    }
    if (this.#t.mic()) {
      for (const i of this.#down) {
        if (this.#rec.has(i)) continue;
        const full = this.#t.full(i);
        if (!full || this.#holds.age(i, now) >= OVER_MS) this.#listen(i, now, full);
      }
    }
    this.#say();
  }

  /** Everything let go and nothing kept: a game starts, the page or the studio goes. */
  drop(): void {
    const all = this.listening;
    this.#rec.clear(); this.#holds.clear(); this.#down.clear(); this.#answers = [];
    for (const i of all) this.#t.forget(i);
  }

  #tap(r: Recording): boolean { return !r.over && r.up !== null && r.up - r.since < TAP_MS; }
  #listen(i: number, now: number, over: boolean): void {
    this.#rec.set(i, { since: now, up: null, over, enough: false, ended: false });
    this.#t.listen(i);
  }
  #finish(i: number, r: Recording, now: number): void {
    this.#rec.delete(i);
    if (this.#tap(r)) this.#t.forget(i); else this.#t.keep(i, now - r.up!);
    this.#answers.push(i);
  }
  #say(): void {
    if (this.#rec.size > 0 || this.#answers.length === 0) return;
    const pads = this.#answers;
    this.#answers = [];
    this.#t.answer(pads);
  }
}

// ── what is kept of it ──────────────────────────────────────────────

/** A piece of the microphone, and how loud it had to be then to be his voice (roomLevel.ts; Infinity: the room was not known yet). */
export interface Piece { x: Float32Array; bar: number }

const HOP = 256;
/** This much of the quiet stays at each end. */
const EDGE_S = 0.03;
/** Under this much voice in all it was a click. */
const SHORTEST_S = 0.06;
/** Two sounds closer than this are one. */
const JOIN_S = 0.04;
/** His hand on the pad: this short, this close to going down or coming up, and quiet beside it. */
const THUMP_S = 0.1, THUMP_BEFORE_S = 0.06, THUMP_AFTER_S = 0.2;
/** How far out from the voice its soft ends may reach: an s, an f, a breath of an h. */
const SOFT_BEFORE_S = 0.25, SOFT_AFTER_S = 0.3;
/** And how weak they may be in a still room; in any other, twice what the recording has when he is quiet. */
const SOFT_LEAST = 0.0035;

/**
 * The sound in a recording: without the quiet round it and without his hand on the pad, evened to
 * the level of the kits beside it, with soft ends. Null when he said nothing. `at` is when the pad
 * went down and came up, in seconds into the recording.
 */
export function cut(pieces: readonly Piece[], rate: number, at: { press: number; up: number }): Float32Array<ArrayBuffer> | null {
  const n = pieces.reduce((k, p) => k + p.x.length, 0), hops = Math.floor(n / HOP);
  if (hops < 4) return null;
  const x = new Float32Array(n), bar = new Float32Array(hops);
  let o = 0;
  for (const p of pieces) {
    x.set(p.x, o);
    for (let h = Math.ceil(o / HOP); h * HOP < o + p.x.length && h < hops; h++) bar[h] = p.bar;
    o += p.x.length;
  }
  // How loud it is round each hop, over about 20 ms: shorter than that a low voice comes and goes.
  const e = new Float32Array(hops), rms = new Float32Array(hops);
  for (let h = 0; h < hops; h++) { let s = 0; for (let i = h * HOP; i < (h + 1) * HOP; i++) s += x[i] * x[i]; e[h] = s / HOP; }
  for (let h = 0; h < hops; h++) {
    let s = 0, k = 0;
    for (let j = Math.max(0, h - 1); j <= Math.min(hops - 1, h + 2); j++) { s += e[j]; k++; }
    rms[h] = Math.sqrt(s / k);
  }

  // The microphone was just turned on: what is known a little later, or what this recording itself says of the room.
  const quiet = Float32Array.from(rms).sort()[Math.floor(hops * 0.2)];
  let known = Math.max(VOICE_MIN, quiet * OPEN_OVER);
  for (let h = hops - 1; h >= 0; h--) if (Number.isFinite(bar[h])) known = bar[h]; else bar[h] = known;

  const hop = (s: number) => (s * rate) / HOP;
  let voice: { a: number; b: number }[] = [];
  for (let h = 0; h < hops; h++) {
    if (rms[h] <= bar[h]) continue;
    const last = voice[voice.length - 1];
    if (last && h - last.b <= hop(JOIN_S)) last.b = h + 1; else voice.push({ a: h, b: h + 1 });
  }
  const thump = (v: { a: number; b: number } | undefined, when: number) => v !== undefined
    && v.b - v.a <= hop(THUMP_S) && v.a >= hop(when - THUMP_BEFORE_S) && v.a <= hop(when + THUMP_AFTER_S);
  let from = 0, to = hops;
  if (thump(voice[0], at.press)) { from = voice[0].b; voice = voice.slice(1); }
  if (voice.length > 1 && thump(voice[voice.length - 1], at.up)) { to = voice[voice.length - 1].a; voice = voice.slice(0, -1); }
  if (voice.reduce((s, v) => s + v.b - v.a, 0) < hop(SHORTEST_S)) return null;

  // Out from the voice as long as it is more than the room: the first consonant is softer than the bar.
  let a = voice[0].a, b = voice[voice.length - 1].b;
  const soft = (h: number) => rms[h] > Math.min(bar[h], Math.max(quiet * 2, SOFT_LEAST));
  for (const end = Math.max(from, a - hop(SOFT_BEFORE_S)); a > end && soft(a - 1);) a--;
  for (const end = Math.min(to, b + hop(SOFT_AFTER_S)); b < end && soft(b);) b++;

  const start = Math.max(0, Math.round(a * HOP - EDGE_S * rate));
  const end = Math.min(n, Math.round(b * HOP + EDGE_S * rate), start + MAX_S * rate);
  const sound = x.slice(start, end);
  normalise(sound);
  return render(sound, { start: 0, end: sound.length }, rate);
}

// ── kept on the server, now or later ────────────────────────────────

/** Until the server has it: soon, then less and less often, and at last once a minute. */
const AGAIN_MS = [2_000, 10_000, 30_000, 60_000];

/**
 * What still has to reach the server, one sound a pad and one request at a time, so a pad recorded
 * twice ends with the last. It lives with the page: what a server that was away never got is gone
 * with a reload, and he has heard it until then.
 */
export class SaveQueue<T> {
  readonly #send: (slot: number, x: T) => Promise<boolean>;
  readonly #later: (fn: () => void, ms: number) => void;
  readonly #todo = new Map<number, { x: T }>();
  #sending = false;
  #misses = 0;
  #stopped = false;

  constructor(send: (slot: number, x: T) => Promise<boolean>, later: (fn: () => void, ms: number) => void = (fn, ms) => { setTimeout(fn, ms); }) {
    this.#send = send; this.#later = later;
  }
  /** Pad `slot`'s newest sound is not on the server yet. */
  waiting(slot: number): boolean { return this.#todo.has(slot); }
  put(slot: number, x: T): void {
    this.#todo.delete(slot);
    this.#todo.set(slot, { x });
    void this.#go();
  }
  stop(): void { this.#stopped = true; this.#todo.clear(); }

  async #go(): Promise<void> {
    if (this.#sending) return;
    this.#sending = true;
    for (let next = this.#next(); next; next = this.#next()) {
      const [slot, it] = next;
      const kept = await this.#send(slot, it.x).catch(() => false);
      if (kept) { this.#misses = 0; if (this.#todo.get(slot) === it) this.#todo.delete(slot); continue; }
      if (this.#stopped) break;
      this.#later(() => { void this.#go(); }, AGAIN_MS[Math.min(this.#misses++, AGAIN_MS.length - 1)]);
      break;
    }
    this.#sending = false;
  }
  #next(): [number, { x: T }] | null {
    for (const e of this.#todo) return e;
    return null;
  }
}
