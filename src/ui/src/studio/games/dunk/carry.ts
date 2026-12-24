/**
 * Who plays which part in Dunk, and how much of it the band still plays under him. Pure, so
 * carry.test.ts drives it under node: times are seconds on whatever clock the caller has.
 *
 * The band plays. After a few bars one of them sits down and the place is his. A soft helper goes on
 * playing it, so he hears when; once he has carried it for two bars the helper is silent, and it is
 * back within a bar when he stops. Every eight bars the next one waves: hit that drum, and its place
 * is his too. A place he has left alone for eight bars is taken back by its own, but never his last.
 * With every place his, it is the next groove that waves.
 *
 * Nothing here says right or wrong, nothing leaves this file as a number, and nothing is stored.
 */
import { partsOf, sideOf, type Drum, type Groove, type Part, type Side } from "./grooves.ts";

/** A hit belongs to a beat it lies this near, before or after. */
export const NEAR_S = 0.15;
/** How long the whole band plays before the first one sits down: at the start, and after a new groove. */
export const INTRO_BARS = 2;
export const OFFER_BARS = 8;
export const BACK_BARS = 8;

export type Who = "band" | "helper" | "him";

export interface Place {
  readonly part: Part;
  readonly side: Side;
  /** The one who plays it has sat down: it is his. */
  his: boolean;
  /** The soft helper plays along. Only while it is his. */
  helper: boolean;
}

interface State extends Place {
  /** His latest hits on this drum. */
  hits: number[];
  /** Of the latest beats of this part: did he play it? */
  carried: boolean[];
  /** Whole bars since he last touched this drum. */
  alone: number;
  readonly perBar: number;
}

export class Carry {
  readonly #places: State[];
  readonly #sides: Side[];
  /** Bars until the first places open; 0: they are open. */
  #intro: number;
  /** For each player: bars since something last changed hands, and the place that is being offered. */
  readonly #since: [number, number] = [0, 0];
  readonly #offer: [State | null, State | null] = [null, null];

  /** `keep`: the drums he already had, when only the groove changes: a drummer stays at his drums. */
  constructor(groove: Groove, players: 1 | 2, o: { intro?: number; keep?: readonly Drum[] } = {}) {
    this.#places = partsOf(groove, players).map((part) => ({
      part, side: players === 2 ? sideOf(part[0]) : 0, his: false, helper: false, hits: [], carried: [], alone: 0,
      perBar: [...part[1]].filter((c) => c === "x").length,
    }));
    this.#sides = players === 2 ? [0, 1] : [0];
    this.#intro = o.intro ?? INTRO_BARS;
    for (const p of this.#places) if (o.keep?.includes(p.part[0])) this.#take(p);
    if (this.#intro <= 0) this.#open();
  }

  get places(): readonly Place[] { return this.#places; }
  /** The drums that are his now. */
  get his(): Drum[] { return this.#places.filter((p) => p.his).map((p) => p.part[0]); }
  /** The drum whose player is waving at this child now, or null. */
  offered(side: Side = 0): Drum | null { return this.#offer[side]?.part[0] ?? null; }
  /** The place each child gets first. */
  first(side: Side = 0): Drum | null { return this.#places.find((p) => p.side === side)?.part[0] ?? null; }
  get opened(): boolean { return this.#intro <= 0; }
  /** Every place has been theirs for eight bars, and nobody is left to wave: the next groove may. */
  get more(): boolean { return this.opened && this.#sides.every((s) => this.#since[s] >= OFFER_BARS && !this.#offer[s]); }

  /** Who sounds this part now. */
  who(p: Place): Who { return !p.his ? "band" : p.helper ? "helper" : "him"; }

  /** A bar has begun. */
  bar(): void {
    if (this.#intro > 0) { if (--this.#intro === 0) this.#open(); return; }
    for (const s of this.#sides) {
      this.#since[s]++;
      const mine = this.#places.filter((p) => p.side === s && p.his);
      for (const p of mine) p.alone++;
      // The one he took last goes back first, and one place is always his.
      if (mine.length > 1) {
        const left = mine.reverse().find((p) => p.alone > BACK_BARS);
        if (left) { left.his = left.helper = false; this.#since[s] = 0; }
      }
      if (this.#since[s] >= OFFER_BARS) this.#offer[s] ??= this.#places.find((p) => p.side === s && !p.his) ?? null;
    }
  }

  /** He hit a drum. True when that took a place: somebody sat down for him. */
  hit(drum: Drum, side: Side, t: number): boolean {
    const p = this.#places.find((q) => q.part[0] === drum && q.side === side);
    if (!p) return false;
    p.alone = 0;
    p.hits.push(t);
    if (p.hits.length > 24) p.hits.shift();
    if (p.his) return false;
    // While the whole band still plays: the first place is his as soon as he wants it.
    if (this.#intro > 0 ? drum !== this.first(side) : this.#offer[side] !== p) return false;
    if (this.#intro > 0) { this.#intro = 0; this.#open(); return true; }
    this.#take(p);
    return true;
  }

  /** A beat of this part, at time `t`, has been and gone (NEAR_S past it): did he play it? */
  passed(place: Place, t: number): void {
    const p = place as State;
    if (!p.his) return;
    p.carried.push(p.hits.some((h) => Math.abs(h - t) <= NEAR_S));
    // A bar's worth of its beats, the latest and the one before it: how many of them he played.
    const n = p.perBar, played = (back: number) => p.carried.slice(-n * (back + 1), back ? -n * back : undefined).filter(Boolean).length;
    if (p.helper) {
      // Half or more, two bars running: it is his.
      if (p.carried.length >= 2 * n && played(0) >= n / 2 && played(1) >= n / 2) { p.helper = false; p.carried = []; }
    } else if (Math.min(p.carried.length, n) - played(0) > n / 2) { p.helper = true; p.carried = []; }
    if (p.carried.length > 2 * n) p.carried.shift();
  }

  /** The game stood still (Space): it goes on with the helper beside him. */
  rested(): void { for (const p of this.#places) if (p.his) { p.helper = true; p.carried = []; } }

  #take(p: State): void {
    p.his = p.helper = true;
    p.carried = []; p.alone = 0;
    this.#since[p.side] = 0;
    this.#offer[p.side] = null;
  }
  #open(): void {
    for (const s of this.#sides) {
      const p = this.#places.find((q) => q.side === s);
      if (p && !p.his) this.#take(p);
    }
  }
}
