/**
 * Whether it is his voice in the microphone, or the room, pure, so roomLevel.test.ts drives it.
 *
 * The microphone can be on while his record or a video plays (openMic.ts), and then the room is
 * never quiet. Chromium's echo cancelling hears what the page plays, but not the record, which
 * squeezelite plays outside it: a loud chorus would open the gate and come out again as a mouse
 * chorus.
 *
 * What tells them apart is time. A voice has gaps: after a word or two there is half a second of
 * nothing but the room. Music has a beat, and hardly half a second without one. So time is cut in
 * half seconds, each remembered by its loudest moment, and the room is the QUIETEST of the last few
 * of them. Nothing he does can raise it, not even a shout as he turns it on (an average, or the
 * loudest moment, made that shout the room, and he was not heard again until he out-shouted it).
 *
 * That is slow to see a chorus come. The kiosk's own feed is not: it says how loud the record is
 * right now, and the same half seconds say what the microphone makes of it.
 */

/** Nothing goes out until this much of the room has been heard. */
export const ROOM_FIRST_S = 0.8;
/** His voice opens the gate this many times over the room (6 dB), and keeps it open down to KEEP_OVER. */
export const OPEN_OVER = 2;
export const KEEP_OVER = 1.25;
/** Nothing under this is a voice: a quiet room's hum, and more of it while something plays. */
export const VOICE_MIN = 0.018, VOICE_MIN_PLAYING = 0.05;
/** How long the gate stays open after the last loud moment. */
export const HOLD_S = 0.24;
/** A part of time, longer than a beat takes to come back; and how many are remembered (6 s: a long note is a note, what goes on longer is the room). */
const PART_S = 0.5, PARTS = 12;
/** What the microphone makes of the record is remembered longer: it changes only with the volume. */
const RATIOS = 40;
/** The record is heard here a little after the feed has it: its loudest of this long back. */
const FEED_S = 0.4;
/**
 * Only the feed from the first two tenths of a half second is compared with the microphone: the rest of it
 * may not be heard before the next. A song that began right at the end of one looked like a record
 * the microphone hardly hears, and the gate stood open to it for as long as that was remembered.
 */
const FEED_FIRST = 2;
/** Such a half second is looked for in steps of a tenth: between two words there is seldom one that begins just where a part does. */
const TENTHS = 5;

export class RoomLevel {
  /**
   * How many half seconds the room is remembered. Longer for somebody who sings a whole song (synge.ts,
   * toner.ts): with 6 s, a voice that never leaves half a second open becomes "the room" and is shut out.
   */
  readonly #keep: number;
  readonly #keepRatios: number;
  constructor(keep = PARTS, keepRatios = RATIOS) { this.#keep = keep; this.#keepRatios = keepRatios; }
  /** The loudest moment of each half second, oldest first, and of the one that is going. */
  #parts: number[] = [];
  #part = 0;
  #tenths: { mic: number; feed: number }[] = [];
  #tenth = { mic: 0, feed: 0, s: 0 };
  /** The least the microphone has made of the record in this part. */
  #least = Infinity;
  #partS = 0;
  /** The microphone's level for a level of 1 in the feed, one a half second in which the record sounded. */
  #ratios: number[] = [];
  #feeds: { v: number; left: number }[] = [];
  #heardS = 0;
  #held = 0;
  open = false;
  /** What his voice has to be over now to open it, for judging a recording afterwards (mine.ts); Infinity until the room is heard. */
  bar = Infinity;

  /**
   * `rms` in the microphone over the last `dt` seconds; `feed`, how loud the record is now (0..1),
   * null when there is no feed; `playing`, whether anything sounds in the room at all.
   * `sung`: a song asks for a voice now. Then nothing is learnt: somebody who sings on with short breaths
   * would become the room after a while, and be shut out (his kiosk, 2026-12-30).
   * Returns whether his voice is in it.
   */
  hear(rms: number, dt: number, feed: number | null = null, playing = false, sung = false): boolean {
    this.#heardS += dt;
    for (const f of this.#feeds) f.left -= dt;
    this.#feeds = this.#feeds.filter((f) => f.left > 0);
    if (feed !== null) this.#feeds.push({ v: feed, left: FEED_S });
    const record = Math.max(0, ...this.#feeds.map((f) => f.v));

    if (sung) { this.#tenths = []; this.#tenth = { mic: 0, feed: 0, s: 0 }; this.#least = Infinity; this.#part = this.#partS = 0; }
    else this.#learn(rms, dt, feed);
    const quietest = this.#parts.length ? Math.min(...this.#parts) : 0;
    const ofRecord = this.#ratios.length ? Math.min(...this.#ratios) * record : 0;
    const least = playing ? VOICE_MIN_PLAYING : VOICE_MIN, room = Math.max(quietest, ofRecord);
    this.bar = this.#heardS < ROOM_FIRST_S ? Infinity : Math.max(least, room * OPEN_OVER);
    if (this.bar === Infinity) return (this.open = false);
    const bar = Math.max(least, room * (this.open ? KEEP_OVER : OPEN_OVER));
    this.#held = rms > bar ? HOLD_S : Math.max(0, this.#held - dt);
    return (this.open = this.#held > 0);
  }

  /** Another moment of the room, and of the record in it. */
  #learn(rms: number, dt: number, feed: number | null): void {
    this.#part = Math.max(this.#part, rms);
const ten = this.#tenth;
    ten.mic = Math.max(ten.mic, rms); ten.feed = Math.max(ten.feed, feed ?? 0); ten.s += dt;
    if (ten.s >= PART_S / TENTHS) {
      this.#tenths.push({ mic: ten.mic, feed: ten.feed }); this.#tenth = { mic: 0, feed: 0, s: 0 };
      if (this.#tenths.length > TENTHS) this.#tenths.shift();
      const first = Math.max(...this.#tenths.slice(0, FEED_FIRST).map((x) => x.feed));
      if (this.#tenths.length === TENTHS && first > 0.02) this.#least = Math.min(this.#least, Math.max(...this.#tenths.map((x) => x.mic)) / first);
    }
    this.#partS += dt;
    if (this.#partS >= PART_S) {
      this.#parts.push(this.#part);
      if (this.#parts.length > this.#keep) this.#parts.shift();
      if (this.#least < Infinity) this.#ratios.push(this.#least);
      if (this.#ratios.length > this.#keepRatios) this.#ratios.shift();
      this.#part = this.#partS = 0; this.#least = Infinity;
    }
  }

  /** The music or its volume changed: what was heard before says nothing now. */
  forget(): void {
    this.#parts = []; this.#ratios = []; this.#feeds = [];
    this.#tenths = []; this.#tenth = { mic: 0, feed: 0, s: 0 }; this.#least = Infinity;
    this.#part = this.#partS = this.#heardS = this.#held = 0;
    this.open = false;
  }
}
