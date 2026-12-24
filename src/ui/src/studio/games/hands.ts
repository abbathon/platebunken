/**
 * What his hands do to the record in Snurr: the rules (punch.ts) and the sound (bend.ts) together,
 * and what the picture needs to show the same. No DOM and no clock of its own, so a minute of both
 * fists can be played through it offline and measured.
 */
import {
  DYKK, DYKK_KINDS, HAKK, HAKK_BEATS, Punches, ROM, ROM_KINDS, SNU, SNU_KINDS, cutAt, rowOf, turnAt,
  type Cut, type Deck, type DykkKind, type Head, type Push, type RomKind, type Turn,
} from "./punch.ts";
import type { Bend } from "./bend.ts";

/** What is heard from `at` on, until the next one. */
export interface Shot { readonly at: number; readonly head: Head; readonly dykk: DykkKind | null; readonly rom: RomKind | null }

export class Hands {
  readonly #bend: Bend;
  readonly #punches = new Punches();
  readonly #cuts = new WeakMap<Push, Cut>();
  readonly #turns = new WeakMap<Push, Turn>();
  #tops: (Push | null)[] = [null, null, null, null];
  #decks: { deck: Deck; from: number }[] = [];
  #shots: Shot[] = [];
  #last = 0;

  constructor(bend: Bend) { this.#bend = bend; }

  /** The record he hears from `at`. */
  song(deck: Deck, buffer: AudioBuffer, at: number): void {
    this.#decks = [...this.#decks.slice(-1), { deck, from: at }];
    this.#bend.song(deck, buffer, at);
    if (!this.#shots.length) this.#shots.push({ at: 0, head: { deck, cut: null, turn: null }, dykk: null, rom: null });
  }
  deckAt(t: number): Deck { return (this.#decks.findLast((d) => d.from <= t) ?? this.#decks[0]).deck; }

  /** The pads that are heard now, for their light. */
  sounding(pad: number): boolean { return this.#punches.has(pad); }
  press(pad: number, at: number): void {
    at = this.#on(at);
    const deck = this.deckAt(at), loud = (from: number, len: number) => this.#bend.loud(deck, from, len);
    const p = this.#punches.press(pad, at, deck.beat), row = rowOf(pad);
    if (pad % 4 === HAKK) this.#cuts.set(p, cutAt(deck, at, HAKK_BEATS[row], loud));
    if (pad % 4 === SNU) this.#turns.set(p, turnAt(deck, at, SNU_KINDS[row], loud));
    this.#sync(at);
  }
  letGo(pad: number, at: number): void { this.#punches.letGo(pad, this.#on(at)); this.settle(at); }
  /** Taps whose beat is over. Called often. */
  settle(at: number): void { at = this.#on(at); this.#punches.settle(at); this.#sync(at); }
  clear(at: number): void { this.#punches.clear(); this.#sync(this.#on(at)); }
  press01(v: number, at: number): void { this.#bend.press(v, this.#on(at)); }

  /** What he hears at `t`. */
  shotAt(t: number): Shot {
    const k = this.#shots.findLastIndex((s) => s.at <= t);
    // Nothing older is asked for again.
    if (k > 0) this.#shots.splice(0, k);
    const s = this.#shots[0];
    return s.head.cut || s.head.turn ? s : { ...s, head: { deck: this.deckAt(t), cut: null, turn: null } };
  }

  /** Times only go forward: a ramp may not be drawn into one that has begun. */
  #on(at: number): number { return (this.#last = Math.max(this.#last, at)); }

  /** Tell the sound what changed, and only that. */
  #sync(at: number): void {
    const tops = ([HAKK, SNU, DYKK, ROM] as const).map((c) => this.#punches.top(c)), was = this.#tops;
    if (tops.every((p, c) => p === was[c])) return;
    this.#tops = tops;
    const [h, s, d, r] = tops, deck = this.deckAt(at);
    const head: Head = { deck, cut: h ? this.#cuts.get(h)! : null, turn: s ? this.#turns.get(s)! : null };
    const dykk = d ? DYKK_KINDS[rowOf(d.pad)] : null, rom = r ? ROM_KINDS[rowOf(r.pad)] : null;
    if (h !== was[HAKK] || s !== was[SNU]) this.#bend.head(head, at);
    if (d !== was[DYKK]) this.#bend.dykk(dykk, deck, at);
    if (r !== was[ROM]) this.#bend.rom(rom, at);
    if (tops.some(Boolean) !== was.some(Boolean)) this.#bend.bent(tops.some(Boolean), at);
    this.#shots.push({ at, head, dykk, rom });
  }
}
