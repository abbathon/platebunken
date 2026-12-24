/**
 * Telletromma's counting rules (research 21 §3.4), with no DOM or sound, so they are tested on
 * their own (count.test.ts).
 *
 * Every hit of his counts, one by one, until the number. If he stops early (two bars) or never
 * starts (four bars), the giant taps the rest on the beat, counting on from where he stopped. From
 * then on the giant owns the count: his taps count and the child's hits are drumming along with
 * him (they sound and the giant stomps a little, but they are not counted), so the count never
 * races and the number is never passed. A round he finished himself is "himself"; one the giant
 * helped is "together". Nothing is ever "too many" or "too few".
 *
 * A hit counts at the pace a number can be said. Drumming wildly, he had ten counted before "one"
 * was out: a hit closer than that to the last one counted is drumming along, and only sounds.
 */
export const SPEAK_S = 0.22;
export type Beat = "tap" | "remind" | null;

export class Counting {
  readonly n: number;
  /** How many are counted so far. */
  k = 0;
  /** Beats since his last hit. */
  idle = 0;
  /** The giant is counting the rest. */
  helping = false;
  constructor(n: number) { this.n = n; }

  get done(): boolean { return this.k >= this.n; }

  #lastAt = -Infinity;
  /** His hit at `at` seconds. True if it counted (the next number); false if it is drumming along. */
  hit(at = Infinity): boolean {
    if (this.done) return false;
    this.idle = 0;
    if (this.helping || at - this.#lastAt < SPEAK_S) return false;
    if (at !== Infinity) this.#lastAt = at;
    this.k++;
    return true;
  }

  /**
   * A beat of the record went by. "tap": the giant counts one (k went up); "remind": say the
   * number again and show where to hit; null: nothing.
   */
  beat(): Beat {
    if (this.done) return null;
    this.idle++;
    if (this.helping) { this.k++; return "tap"; }
    if (this.k === 0 && this.idle === 8) return "remind";
    if ((this.k > 0 && this.idle >= 8) || this.idle >= 16) this.helping = true;
    return null;
  }
}
