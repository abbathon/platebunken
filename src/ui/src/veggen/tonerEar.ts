/**
 * Her voice, or the band in her microphone? Pure, so tonerEar.test.ts drives it.
 *
 * studio/roomLevel.ts asks how LOUD the room is against the record, and that is all one can ask when
 * the record is played by somebody else. Here the page plays the band itself, so more is known: how
 * much there is in it of each part of the scale of tones, right now. A loudspeaker and a room change
 * that by an amount that stays the same for each part. It is learnt while the band counts in, and
 * what the band cannot explain is her.
 *
 * Measured 2026-12-29 on all twelve tunes in two made-up echoing rooms: the band alone passed for a
 * voice 0.1 % of the time (1 % in the worst tune), and a voice 14 dB over it was heard 100 % of it (96 %).
 * By loudness alone the band passed in half of the tunes. Never tried in a real room.
 */

/** The parts, in Hz: where a child's voice and its overtones are. Under 200 a small loudspeaker is a guess. */
export const EDGES = [200, 290, 420, 600, 850, 1200, 1700, 2400, 3400, 4800] as const;
export const PARTS = EDGES.length - 1;

/** A spectrum in dB (AnalyserNode) as how much there is in each part. */
export function partsOf(db: Float32Array, sr: number, out = new Float32Array(PARTS)): Float32Array {
  const hz = sr / 2 / db.length;
  for (let p = 0; p < PARTS; p++) {
    let s = 0;
    for (let i = Math.ceil(EDGES[p] / hz); i < Math.min(db.length, EDGES[p + 1] / hz); i++) if (db[i] > -120) s += 10 ** (db[i] / 10);
    out[p] = Math.sqrt(s);
  }
  return out;
}

/** The room answers for a while after the band: what was heard of it falls by half in this many seconds. */
const RING_S = 0.12, DELAY_S = 0.2;
/** Learnt in pieces of half a second, and never forgotten while the tune lasts. */
const PIECE_S = 0.5;
/** A piece that is hers for this much of it says nothing of the room. */
const HERS = 0.5;
/** What the band explains is taken this many times over, for all that a real room does. */
const SPARE = 2.7;
/** She can only add to what the band makes, so the low pieces are the true ones: this far up from the lowest. */
const TRUE_AT = 0.3;
/** This share of what is heard has to be unexplained, to begin and to go on; and there has to be something to hear. */
const BEGIN = 0.5, GO_ON = 0.3, LEAST = 0.004;
const HOLD_S = 0.2, FIRST_S = 1;

export class BandEar {
  #held = Array.from({ length: PARTS }, () => ({ v: 0, left: 0 }));
  #mic = new Float32Array(PARTS);
  #ref = new Float32Array(PARTS);
  #pieceS = 0;
  /** Of this piece, how much was hers. */
  #sangS = 0;
  #ratios: number[][] = Array.from({ length: PARTS }, () => []);
  #heardS = 0;
  #hold = 0;
  open = false;
  /** The microphone's parts and the band's, `dt` seconds after the last. Is her voice in it? */
  hear(mic: Float32Array, band: Float32Array, dt: number): boolean {
    this.#heardS += dt; this.#pieceS += dt;
    let all = 0, more = 0;
    for (let p = 0; p < PARTS; p++) {
      const h = this.#held[p];
      if (band[p] >= h.v) { h.v = band[p]; h.left = DELAY_S; } else if ((h.left -= dt) < 0) h.v = Math.max(band[p], h.v * 0.5 ** (dt / RING_S));
      this.#mic[p] = Math.max(this.#mic[p], mic[p]); this.#ref[p] = Math.max(this.#ref[p], h.v);
      const g = this.gain(p), known = g * h.v * SPARE;
      all += mic[p] ** 2; more += Math.max(0, mic[p] ** 2 - known ** 2);
    }
    if (this.#pieceS >= PIECE_S) {
      // Nothing is learnt of the room while she sings, or she would become the room.
      const learn = this.#sangS < PIECE_S * HERS;
      for (let p = 0; p < PARTS; p++) { if (learn && this.#ref[p] > 1e-4) this.#ratios[p].push(this.#mic[p] / this.#ref[p]); this.#mic[p] = this.#ref[p] = 0; }
      this.#pieceS = this.#sangS = 0;
    }
    if (this.#heardS < FIRST_S) return (this.open = false);
    const hears = Math.sqrt(more) > LEAST && more > all * (this.open ? GO_ON : BEGIN);
    this.#hold = hears ? HOLD_S : Math.max(0, this.#hold - dt);
    this.open = this.#hold > 0;
    if (this.open) this.#sangS += dt;
    return this.open;
  }
  /**
   * What this room makes of the band in one part. A part the band has not been in yet is taken from
   * the others.
   */
  gain(p: number): number {
    const own = this.#ratios[p];
    if (own.length > 1) return low(own);
    const others = this.#ratios.filter((r) => r.length > 1).map(low);
    return own.length ? own[0] : others.length ? Math.max(...others) : 1;
  }
}
const low = (r: readonly number[]): number => [...r].sort((a, b) => a - b)[Math.min(r.length - 1, Math.max(1, Math.floor(r.length * TRUE_AT)))];
