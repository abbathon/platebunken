/**
 * The rules of Lysløypa (loype.ts draws and sounds them): where he is in the song, what a hit
 * means, when the help comes, how it fades, how fast he goes, and what the band may play. Pure: no
 * DOM, no audio, every time an argument in seconds, so trail.test.ts drives it.
 *
 * The one finding it is built on (docs/research/25-melodies-on-the-pads.md §3): help that is always
 * on makes the learner lean on it, help that comes and goes teaches. So the song waits for him, and
 * the light that says "this pad" comes a little later each time he managed without it, and a little
 * earlier again when he did not. He never sees that, and nothing is ever wrong: his ear tells him.
 *
 * All the numbers here are judgement, to be tuned after ten minutes with him.
 */
import { chordAt, type ChordStep, type Song, type SongNote } from "../../../songs.ts";

// ── how the light fades (§8.3) ─────────────────────────────────────

/** How long a piece waits before it helps: 0 the first time, 3 when he knows it. */
export type Patience = 0 | 1 | 2 | 3;
/** Seconds after the last note is over: the next note hummed (null: never), and the light on its pad. */
export const HUM_AFTER: readonly (number | null)[] = [null, null, 1.0, 1.8];
export const LIGHT_AFTER: readonly number[] = [0, 0.7, 1.8, 3.5];
/** A long last note is not a reason to leave him in the dark: the clock starts no later than this. */
const LONGEST_NOTE_S = 1.6;
/** From this patience on he finds the piece himself: the next visit does not play it to him first. */
export const KNOWS: Patience = 2;

/** One time through a piece. */
export interface Tally {
  /** Notes on another pad than the one before: he had to find them. And how many he found before their light. */
  fresh: number; found: number;
  right: number; wrong: number;
}

/** The piece's patience after this time through. */
export function patienceAfter(p: Patience, t: Tally): Patience {
  // Full light only once: twice is what makes the light the boss.
  if (p === 0) return 1;
  // Nothing to go by (all of it with Enter, which always finds it): as it was.
  if (t.fresh === 0) return p;
  const share = t.found / t.fresh;
  // More other pads than right ones was drumming. Welcome, but it is not knowing.
  if (share >= 0.75 && t.wrong <= t.right) return Math.min(3, p + 1) as Patience;
  return share < 0.5 ? (Math.max(1, p - 1) as Patience) : p;
}

/** What the kiosk's page remembers between visits: each piece's patience, never what he played. */
export type Memory = Readonly<Record<string, Patience>>;
export const pieceId = (song: Song, k: number): string => `${song.id}: ${song.pieces[k].key}`;
export const patienceOf = (m: Memory, song: Song, k: number): Patience => m[pieceId(song, k)] ?? 0;

/** What localStorage held, made safe: only pieces there are, only patience there is. */
export function memoryFrom(raw: unknown, songs: readonly Song[]): Memory {
  const known = new Set(songs.flatMap((s) => s.pieces.map((_, k) => pieceId(s, k)))), out: Record<string, Patience> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw)) if (known.has(k) && (v === 1 || v === 2 || v === 3)) out[k] = v;
  }
  return out;
}

// ── one song, about two minutes (§8.2) ─────────────────────────────

export type Step =
  /** The creature plays: all of it, or a taste of it; and one piece, just before he does. */
  | { do: "hear" | "show"; from: number; to: number }
  /** His turn. The song waits. */
  | { do: "turn"; from: number; to: number }
  /** The band answers a line of his with a bar. */
  | { do: "answer"; phrase: number }
  /** From the start again: a bar from the band, then all of it, his. */
  | { do: "intro" } | { do: "walk"; from: number; to: number }
  | { do: "free" } | { do: "rest" };

/** The steps of a visit. The first time all of it; later a line to listen to, and only the pieces he still needs. */
export function stepsFor(song: Song, m: Memory): Step[] {
  const been = song.pieces.some((_, k) => patienceOf(m, song, k) > 0), all = { from: 0, to: song.notes.length };
  const out: Step[] = [{ do: "hear", ...(been ? song.phrases[0] : all) }];
  song.pieces.forEach((p, k) => {
    if (patienceOf(m, song, k) >= KNOWS) return;
    // Sung twice in a row (all of Fader Jakob): he has just heard it, and played it. The second time is his alone.
    if (song.pieces[k - 1]?.key !== p.key || out.at(-1)?.do !== "turn") out.push({ do: "show", from: p.from, to: p.to });
    out.push({ do: "turn", from: p.from, to: p.to });
    const next = song.pieces[k + 1];
    if (next?.phrase !== p.phrase && next?.key !== p.key) out.push({ do: "answer", phrase: p.phrase });
  });
  return [...out, { do: "intro" }, { do: "walk", ...all }, { do: "free" }, { do: "rest" }];
}

/** He hit a pad while something played by itself: the step where it is his turn. */
export function nextTurn(steps: readonly Step[], at: number): number {
  const k = steps.findIndex((s, i) => i >= at && (s.do === "turn" || s.do === "walk"));
  return k < 0 ? steps.length - 1 : k;
}

// ── his speed (§8.5) ───────────────────────────────────────────────

export const SLOWEST = 50, FASTEST = 140;
/** A gap longer than this is a stop, not a speed. */
const STOP_S = 5;

/** The middle one of his last four gaps, each measured against its note's length. */
export class Pace {
  readonly #units: number;
  readonly #own: number;
  #last: number[] = [];
  constructor(song: Song) { this.#units = song.beatUnits; this.#own = song.bpm; }
  /** `gap` seconds went by from a note `len` eighths long to the next. */
  gap(gap: number, len: number): void {
    if (gap <= 0 || gap > STOP_S) return;
    this.#last = [...this.#last, (60 * len) / this.#units / gap].slice(-4);
  }
  /** Beats a minute. Until he has played a little: a bit slower than the song goes. */
  get bpm(): number {
    if (this.#last.length < 2) return this.#own * 0.85;
    const s = [...this.#last].sort((a, b) => a - b);
    return Math.min(FASTEST, Math.max(SLOWEST, s[s.length >> 1]));
  }
  /** Seconds in an eighth. */
  get eighth(): number { return 60 / (this.bpm * this.#units); }
}

// ── his turn ───────────────────────────────────────────────────────

/** The same pad again sooner than this is one hit: a bounce, or NOTE REPEAT. */
export const BOUNCE_S = 0.09;
/** Two pads this close came down together: fingers do, at this age. */
export const TOGETHER_S = 0.06;

export interface Answer {
  /**
   * `right`: the next note, and on it goes. `other`: another of the song's pads, `outside`: one the
   * song does not use; both sound their own true note and the trail stands still. `near`: came down
   * with the right one. `bounce`: the same hit once more.
   */
  kind: "right" | "other" | "outside" | "near" | "bounce";
  /** How loud, as a share of how hard he hit. */
  loud: number;
  /** The pad before it came down with this one, which was the right one: turn that one down. */
  soften: boolean;
  /** Which note of the song it was, when right. */
  note: number;
  /** The piece it finished, and that piece's patience from now on. */
  done: { id: string; patience: Patience } | null;
  /** The last note of his turn. */
  end: boolean;
}

/** Where he is in the song while it is his turn, and what a hit means there. */
export class Walk {
  readonly song: Song;
  readonly pace: Pace;
  #memory: Memory;
  #at = 0;
  #to = 0;
  /** When the note before was over: the hints count from here. */
  #since = 0;
  #tally: Tally = { fresh: 0, found: 0, right: 0, wrong: 0 };
  /** When he hit the last right one, for his speed; null after somebody else played. */
  #rightAt: number | null = null;
  #wrongAt = -Infinity;
  readonly #hitAt = new Array<number>(16).fill(-Infinity);
  #hummed = false;

  constructor(song: Song, memory: Memory) { this.song = song; this.pace = new Pace(song); this.#memory = memory; }

  get memory(): Memory { return this.#memory; }
  /** The note he is asked for, or null when it is not his turn. */
  get due(): SongNote | null { return this.#at < this.#to ? this.song.notes[this.#at] : null; }
  get at(): number { return this.#at; }
  get piece(): number { return this.song.pieces.findIndex((p) => this.#at >= p.from && this.#at < p.to); }
  /** The patience of the piece he is in; as he left it, when he is in none. */
  get patience(): Patience { const k = this.piece; return k < 0 ? 0 : patienceOf(this.#memory, this.song, k); }

  /** His turn, over these notes. The hints count from `now`. */
  turn(from: number, to: number, now: number): void {
    this.#at = from; this.#to = to; this.#rightAt = null;
    this.#fresh(now);
    this.#tally = { fresh: 0, found: 0, right: 0, wrong: 0 };
  }
  /** Somebody else's turn, or nobody's. */
  rest(): void { this.#to = this.#at; }

  #fresh(since: number): void { this.#since = since; this.#hummed = false; }

  /** When the light on the next pad is due. */
  get lightAt(): number { return this.#since + LIGHT_AFTER[this.patience]; }
  /** Whether the next pad is lit now, and whether this is the moment to hum it (said once). */
  hint(now: number): { light: boolean; hum: boolean } {
    if (!this.due) return { light: false, hum: false };
    const h = HUM_AFTER[this.patience];
    const hum = h !== null && !this.#hummed && now >= this.#since + h;
    if (hum) this.#hummed = true;
    return { light: now >= this.lightAt, hum };
  }

  /** A hit. `found` is false when Enter did it: that always plays the right one, so it says nothing about him. */
  hit(pad: number, now: number, found = true): Answer {
    const say = (kind: Answer["kind"], loud: number, x: Partial<Answer> = {}): Answer => ({ kind, loud, soften: false, note: -1, done: null, end: false, ...x });
    const again = now - this.#hitAt[pad] < BOUNCE_S;
    this.#hitAt[pad] = now;
    if (again) return say("bounce", 0);
    // With the right one a moment ago, whatever it is, even the next one: that was one hand coming down.
    if (this.#rightAt !== null && now - this.#rightAt < TOGETHER_S) return say("near", 0.4);
    const due = this.due;
    if (due?.pad !== pad) {
      if (due) { this.#tally.wrong++; this.#wrongAt = now; }
      return this.song.pads.has(pad) ? say("other", 1) : say("outside", 0.6);
    }
    const soften = now - this.#wrongAt < TOGETHER_S;
    if (soften) { this.#tally.wrong--; this.#wrongAt = -Infinity; }
    this.#tally.right++;
    if (due.fresh && found) { this.#tally.fresh++; if (now < this.lightAt) this.#tally.found++; }
    if (this.#rightAt !== null) this.pace.gap(now - this.#rightAt, this.song.notes[this.#at - 1].len);
    this.#rightAt = now;

    const note = this.#at, k = this.piece;
    let done: Answer["done"] = null;
    if (this.#at + 1 === this.song.pieces[k].to) {
      done = { id: pieceId(this.song, k), patience: patienceAfter(this.patience, this.#tally) };
      this.#memory = { ...this.#memory, [done.id]: done.patience };
      this.#tally = { fresh: 0, found: 0, right: 0, wrong: 0 };
    }
    this.#at++;
    this.#fresh(now + Math.min(LONGEST_NOTE_S, due.len * this.pace.eighth));
    return say("right", 1, { soften, note, done, end: this.#at >= this.#to });
  }
}

// ── the band follows him (§8.5) ────────────────────────────────────

export interface BandBeat {
  /** Where, in eighths. */
  pos: number;
  /** Low note, chord, and how firm the brush is, where there is one. */
  bass?: number;
  chord?: readonly number[];
  brush: number;
}
/** Close to each other, and under the tune. */
export const VOICED: Readonly<Record<ChordStep, readonly number[]>> = { 1: [48, 52, 55], 4: [48, 53, 57], 5: [47, 50, 53] };
const BASS: Readonly<Record<ChordStep, readonly [number, number]>> = { 1: [36, 43], 4: [41, 36], 5: [43, 38] };

/**
 * What the band plays from one place in the song up to, and never at, another: his next note is his.
 * There it holds the chord until he comes. A low note on one and a chord on two, brushes under.
 */
export function bandBetween(song: Song, from: number, to: number, chord: (pos: number) => ChordStep = (p) => chordAt(song, p)): BandBeat[] {
  const out: BandBeat[] = [], u = song.beatUnits, bar = song.beats * u;
  for (let pos = Math.ceil(from - 1e-9); pos < to - 1e-9; pos++) {
    const beat = (pos % bar) / u;
    if (!Number.isInteger(beat)) { out.push({ pos, brush: 0.45 }); continue; }
    // A chord that changes inside the bar is heard there, low note and all.
    const c = chord(pos), turned = beat > 0 && chord(pos - 1) !== c;
    const b: BandBeat = { pos, brush: beat % 2 ? 1 : 0.7 };
    if (beat % 2 === 0 || turned) b.bass = BASS[c][beat % 4 === 2 ? 1 : 0];
    if (beat % 2 === 1 || turned) b.chord = VOICED[c];
    out.push(b);
  }
  return out;
}

/** Free playing at the end: the band goes round on two chords, a bar of each, and everything he hits fits. */
export const FREE_BEATS = 16;
export const freeChord = (song: Song) => (pos: number): ChordStep => (Math.floor(pos / (song.beats * song.beatUnits)) % 2 ? 4 : 1);
