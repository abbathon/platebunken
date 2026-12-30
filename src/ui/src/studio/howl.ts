/**
 * Is the speaker feeding the microphone? Pure, so howl.test.ts drives it.
 *
 * Synge's guard looks for one tone that stands still (veggen/syngeLogic.ts). A voice that is moved
 * in pitch never howls on one tone: every trip round the room lifts the mouse a little more, and
 * it climbs like a siren the guard cannot see (computed for six made-up rooms, 2026-12-24: it saw
 * none of six). What every howl has in common is that it needs the speaker. So when something has
 * sounded without a breath for a while, the voice is turned down for a moment. If what the
 * microphone hears falls with it, the speaker was feeding itself. If not, it is really him.
 */

/** Sounding this long without a drop of BREATH_DB: people breathe, a howl does not. */
export const LONG_S = 1.5;
export const BREATH_DB = 12;
/** The test: this much down, for this long; read only once the room and the buffers have followed. */
export const DIP_GAIN = 0.25, DIP_S = 0.3, READ_AFTER_S = 0.14;
/** Falling this much with it, the microphone was hearing the speaker. */
export const FELL_DB = 6;
/** After a test that found him, he is left alone this long. */
export const LEAVE_S = 4;
/** This many howls within this long: it will not work where he stands, so off. */
export const HOWLS_MAX = 3, HOWLS_S = 20;

export type Verdict = "dip" | "his" | "howl" | "off" | null;

const db = (rms: number) => 20 * Math.log10(Math.max(1e-6, rms));

export class HowlTest {
  #top = -Infinity;
  #soundS = 0;
  #leaveS = 0;
  /** The test that is on: how long, the level before it, and the loudest heard since READ_AFTER_S. A howl is down all that time; a voice is down only between two syllables. */
  #dip: { s: number; before: number; still: number } | null = null;
  #howls: number[] = [];
  #now = 0;

  /** The voice is turned down for a test right now. */
  get dipping(): boolean { return this.#dip !== null; }

  /** The microphone's level (before the voice is turned down) over the last `dt` seconds, and whether the gate is open. */
  hear(rms: number, open: boolean, dt: number): Verdict {
    this.#now += dt;
    this.#leaveS = Math.max(0, this.#leaveS - dt);
    const l = db(rms), d = this.#dip;
    if (d) {
      d.s += dt;
      if (d.s >= READ_AFTER_S) d.still = Math.max(d.still, l);
      if (d.s < DIP_S) return null;
      this.#dip = null;
      this.#restart();
      if (d.before - d.still < FELL_DB) { this.#leaveS = LEAVE_S; return "his"; }
      return this.howled();
    }
    if (!open) { this.#restart(); return null; }
    this.#soundS += dt;
    this.#top = Math.max(this.#top, l);
    if (this.#top - l >= BREATH_DB) { this.#restart(); return null; }
    if (this.#soundS < LONG_S || this.#leaveS > 0) return null;
    this.#dip = { s: 0, before: l, still: -Infinity };
    return "dip";
  }

  /** A howl, found here or by the guard for steady tones. */
  howled(): "howl" | "off" {
    this.#howls = [...this.#howls.filter((t) => this.#now - t < HOWLS_S), this.#now];
    if (this.#howls.length < HOWLS_MAX) return "howl";
    this.#howls = [];
    return "off";
  }

  #restart(): void { this.#top = -Infinity; this.#soundS = 0; }
}
