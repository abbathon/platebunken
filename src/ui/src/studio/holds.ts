/**
 * Which pads he is holding, pure, so holds.test.ts drives it: for what lasts as long as a hold, his
 * own sounds being recorded and the effects he holds on his record.
 *
 * A hold has to end, whatever happens: the note-off can be lost with a pulled cable, and nothing he
 * started may go on by itself. And with NOTE REPEAT on, the JP-1 sends a held pad as a run of short
 * hits (UNVERIFIED on ours), which is one hold to his hand: gaps shorter than BRIDGE_MS are bridged.
 */
export const BRIDGE_MS = 80;
/** Nobody holds a pad this long on purpose without pressing anew or bearing down on it. */
export const LONGEST_MS = 8000;

export class PadHolds {
  /** Pad to when it was last touched, and since when it has been let go (null: still held). */
  readonly #pads = new Map<number, { touched: number; up: number | null; since: number }>();

  /** The pads held now, in the order they were pressed: the last is the newest. */
  get held(): number[] { return [...this.#pads.keys()]; }
  has(i: number): boolean { return this.#pads.has(i); }
  /** How long pad i has been held, in ms. */
  age(i: number, now: number): number { const p = this.#pads.get(i); return p ? now - p.since : 0; }

  /** Pressed. True when this is a new hold, false when it goes on (a repeat). */
  down(i: number, now: number): boolean {
    const p = this.#pads.get(i);
    if (p && (p.up === null || now - p.up < BRIDGE_MS)) { p.up = null; p.touched = now; return false; }
    this.#pads.delete(i);   // to the end of the order again
    this.#pads.set(i, { touched: now, up: null, since: now });
    return true;
  }
  /** Bearing down on it: still there. */
  press(i: number, now: number): void { const p = this.#pads.get(i); if (p) p.touched = now; }
  /** Let go. It counts once BRIDGE_MS have passed without a new hit (`tick`). */
  up(i: number, now: number): void { const p = this.#pads.get(i); if (p && p.up === null) p.up = now; }

  /** Called often (every frame, or 30 ms): the pads whose hold has ended since the last call. */
  tick(now: number): number[] {
    const over = [...this.#pads].filter(([, p]) => (p.up !== null && now - p.up >= BRIDGE_MS) || now - p.touched >= LONGEST_MS).map(([i]) => i);
    for (const i of over) this.#pads.delete(i);
    return over;
  }
  /** Everything let go at once: the cable, the page, the game. Returns what was held. */
  clear(): number[] { const all = this.held; this.#pads.clear(); return all; }
}
