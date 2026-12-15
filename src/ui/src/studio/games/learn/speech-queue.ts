/**
 * The order the learning games' words are said in, with no speech engine, so it is tested on
 * its own (speech-queue.test.ts). voice.ts puts a Piper clip (or the browser's voice) behind it.
 *
 * - "now": cuts off whatever is being said and drops what was waiting (a new number to count to).
 * - "count": a counted number. It never cuts a word off; if one is being said it waits, and a
 *   newer number replaces a waiting one, so fast drumming is heard as whole words that skip ahead
 *   to the latest count ("én … fire") instead of a stutter of cut-off syllables.
 * - "queue": said after everything before it (praise after the last number).
 */
export type SpeakMode = "now" | "count" | "queue";

export interface SpeechOut<T> {
  /** Start saying `item`; call `ended(token)` when it has been said (or failed). */
  speak(item: T, token: number): void;
  /** Stop what is being said. */
  cancel(): void;
}

export class SpeechQueue<T> {
  private out: SpeechOut<T>;
  private current: number | null = null;
  private nextToken = 1;
  private pending: { item: T; mode: SpeakMode }[] = [];
  constructor(out: SpeechOut<T>) { this.out = out; }

  get speaking(): boolean { return this.current !== null; }
  get waiting(): T[] { return this.pending.map((p) => p.item); }

  say(item: T, mode: SpeakMode): void {
    if (mode === "now") {
      this.pending = [];
      if (this.current !== null) { this.current = null; this.out.cancel(); }
      this.start(item);
      return;
    }
    if (this.current === null) { this.start(item); return; }
    const tail = this.pending[this.pending.length - 1];
    if (mode === "count" && tail?.mode === "count") tail.item = item;
    else this.pending.push({ item, mode });
  }

  /** The utterance with this token has finished. Stale tokens (cut off earlier) are ignored. */
  ended(token: number): void {
    if (token !== this.current) return;
    this.current = null;
    const next = this.pending.shift();
    if (next) this.start(next.item);
  }

  hush(): void {
    this.pending = [];
    if (this.current !== null) { this.current = null; this.out.cancel(); }
  }

  private start(item: T): void {
    const token = this.nextToken++;
    this.current = token;
    this.out.speak(item, token);
  }
}
