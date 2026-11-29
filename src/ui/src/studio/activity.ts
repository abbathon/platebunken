/**
 * Tells the server when the child starts and stops playing, so it can duck or pause the
 * record (studioRecordMode, src/server/studio.ts). In `mix` the server ignores these, but the
 * page does not need to know the mode: it reports, the server decides.
 *
 *   - "playing" at once on the first hit, then at most every REPORT_MS while hits keep coming
 *     — the server only needs to know he is still there, not every hit.
 *   - While a key is held and nothing new is hit, a heartbeat every HEARTBEAT_MS, so the
 *     server's own timeout (which exists so a page that dies cannot leave the record ducked)
 *     does not fire under a long chord.
 *   - "idle" once, after IDLE_MS with nothing played and nothing held. The pause is long
 *     enough that a child catching his breath between hits does not bounce the record.
 *
 * Pure apart from the injected clock and send, so connection.test.ts drives it.
 */
export const REPORT_MS = 500;
export const IDLE_MS = 2500;
export const HEARTBEAT_MS = 2000;
const TICK_MS = 500;

export interface ActivityOptions {
  send: (playing: boolean) => void;
  /** Whether anything is still held down — a held key is still playing. */
  held: () => boolean;
  now?: () => number;
  setTimeout?: (fn: () => void, ms: number) => number;
  clearTimeout?: (id: number) => void;
}

export class ActivityReporter {
  readonly #o: Required<ActivityOptions>;
  #playing = false;
  #lastHit = -Infinity;
  #lastSent = -Infinity;
  #timer = 0;

  constructor(o: ActivityOptions) {
    this.#o = {
      now: () => performance.now(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
      ...o,
    };
  }

  /** Whether he counts as playing right now — what the server is being told. */
  get active(): boolean { return this.#playing; }

  /** Something was played: a pad hit or a key pressed. */
  played(): void {
    const now = this.#o.now();
    this.#lastHit = now;
    if (!this.#playing || now - this.#lastSent >= REPORT_MS) this.#send(true, now);
    if (!this.#playing) {
      this.#playing = true;
      this.#arm();
    }
  }

  /** The studio is going away. If he was playing, say he has stopped. */
  stop(): void {
    this.#o.clearTimeout(this.#timer);
    if (this.#playing) {
      this.#playing = false;
      this.#send(false, this.#o.now());
    }
  }

  #arm(): void {
    this.#timer = this.#o.setTimeout(() => this.#tick(), TICK_MS);
  }

  #tick(): void {
    if (!this.#playing) return;
    const now = this.#o.now();
    if (this.#o.held()) {
      if (now - this.#lastSent >= HEARTBEAT_MS) this.#send(true, now);
      this.#lastHit = Math.max(this.#lastHit, now);   // idle counts from letting go
    } else if (now - this.#lastHit >= IDLE_MS) {
      this.#playing = false;
      this.#send(false, now);
      return;
    }
    this.#arm();
  }

  #send(playing: boolean, now: number): void {
    this.#lastSent = now;
    this.#o.send(playing);
  }
}
