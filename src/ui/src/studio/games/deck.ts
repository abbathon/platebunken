/**
 * The record a game plays: his, from his speaker.
 *
 * A game starts at once on the demo beat his record is given (record.ts `styleFor`), in his
 * cover's colours. If the record is playing on his speaker, the deck asks the kiosk helper for
 * its tape (../tape.ts `fetchTape`) until it holds enough of it, and hands over to the record's own
 * sound at a bar line (`onchange`). From then on the record waits on the speaker (the owner's
 * choice, 2026-12-04): the game IS the record, so he never hears it twice, and it comes back
 * when the game ends (`stop`).
 *
 * No record, or one that is paused: the demo beat, and the speaker is left as it is. If the record
 * begins in the middle of the game, the hand-over comes then: never both at once.
 */
import { estimateBpm } from "../pattern.ts";
import { fetchTape } from "../tape.ts";
import { decodeTape } from "../chop.ts";
import { barsOf, newest, sounds, styleFor, tapeIsEnough, untilItPlays } from "./record.ts";
import { ctx, demoSong, type Song } from "./sound.ts";

/** What the page knows about the record on his speaker. */
export interface DeckRecord {
  uri: string | null;
  /** The big cover's URL, same origin (the server's image proxy), or null. */
  cover: string | null;
  /** When he picked the game. */
  playing: boolean;
  /** Now, as the page last heard it. */
  playsNow?: () => boolean;
}

/** What holds the record on the speaker while the game plays it (index.ts, gameClaim("record")). */
export interface Hold { start(): void; stop(): void }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mono samples of the record → a Song of its whole bars, looping cleanly; null if no tempo is heard. */
export function songFromMono(mono: Float32Array, rate: number, name: string): Song | null {
  const bpm = estimateBpm(mono, rate);
  if (!bpm) return null;
  const b = barsOf(mono, rate, bpm);
  if (!b) return null;
  const barN = Math.round((240 / bpm) * rate);
  const from = Math.round(b.start * rate), n = Math.min(b.bars * barN, mono.length - from);
  const buf = ctx.createBuffer(1, n, rate);
  const d = buf.getChannelData(0);
  d.set(mono.subarray(from, from + n));
  // A few ms of fade at the seam, so the loop does not click.
  const f = Math.min(Math.floor(rate * 0.004), n >> 2);
  for (let i = 0; i < f; i++) { d[i] *= i / f; d[n - 1 - i] *= i / f; }
  return { buffer: buf, bpm, downbeat: 0, name };
}

/** A cover, readable by a canvas for its colours; null if it will not load. */
export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

export class GameDeck {
  song: Song;
  /** The record's own sound is playing (not the demo beat); the speaker waits. */
  ready = false;
  onchange: ((song: Song) => void) | null = null;
  #live = true;
  #hold: Hold;

  private constructor(song: Song, hold: Hold) { this.song = song; this.#hold = hold; }

  /** The demo beat at once; the tape follows if the record is on his speaker. */
  static async open(rec: DeckRecord, hold: Hold): Promise<GameDeck> {
    const d = new GameDeck(await demoSong(styleFor(rec.uri ?? "")), hold);
    if (rec.uri) void d.#waitTape(rec);
    return d;
  }

  /** Once the record plays, ask the helper for its tape until it holds enough music, then hand over to it. */
  async #waitTape(rec: DeckRecord): Promise<void> {
    if (!await untilItPlays(rec, () => this.#live, () => wait(500))) return;
    for (let tries = 0; tries < 20 && this.#live; tries++) {
      if (tries) await wait(1500);
      const raw = await fetchTape();
      if (!this.#live) return;
      const tape = raw && decodeTape(raw);
      if (!tape || !tapeIsEnough(tape)) continue;
      // The newest 12 s at most: the record he hears now, not what played before it.
      const fresh = newest(tape, 12);
      if (!sounds(fresh.mono)) continue;
      const song = songFromMono(fresh.mono, fresh.rate, "tape");
      if (!song || !this.#live) continue;
      this.song = song;
      this.ready = true;
      this.#hold.start();
      this.onchange?.(song);
      return;
    }
  }

  /** The game ended: the record comes back on his speaker. */
  stop(): void {
    this.#live = false;
    if (this.ready) this.#hold.stop();
  }
}
