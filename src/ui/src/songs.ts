/**
 * The songs he can learn on the pads (songs.json), and how to read them. Pure: no DOM, no sound, so
 * songs.test.ts drives it. Outside studio/, for the same songs fit his sister's keys as well.
 *
 * Where the notes were read, and why each tune is free to use: docs/research/25-melodies-on-the-pads.md
 * §6. Only the tune is ours to take: the words are never shown or sung.
 *
 *   notes   a step of the scale, then `:` and its length in eighths (none: one). `5,` is the so below
 *           do, `1'` the do above. `|` is a bar line.
 *   chords  one a bar, `/` splits the bar in two. 1 = C, 4 = F, 5 = G7.
 *
 * The layout (§5.2) is the same in every song and can never change: once he knows a tune, his hand
 * knows where it lies. Plain rows, the tone rises to the right and row by row, do on pad 5.
 *
 *     2'  3'  4'  5'     pads 13-16
 *     5   6   7   1'     pads 9-12
 *     1   2   3   4      pads 5-8
 *     4,  5,  6,  7,     pads 1-4, nearest him
 */
import list from "./songs.json" with { type: "json" };

export type ChordStep = 1 | 4 | 5;

export interface SongNote {
  /** Which of the sixteen pads, 0 bottom left. */
  pad: number;
  midi: number;
  /** Its length, and where it starts, in eighths. */
  len: number;
  pos: number;
  /** Not the same pad as the note before it: one he has to find. */
  fresh: boolean;
}

/** At most two bars: what he can hear and then play. */
export interface Piece {
  /** The notes themselves: the same line coming back is the same piece, wherever it stands. */
  key: string;
  from: number;
  /** Past its last note. */
  to: number;
  phrase: number;
}

export interface Song {
  id: string;
  title: string;
  /** Beats a minute when we play it, and in a bar; eighths in a beat. */
  bpm: number;
  beats: number;
  beatUnits: number;
  notes: readonly SongNote[];
  pieces: readonly Piece[];
  phrases: readonly { from: number; to: number }[];
  /** The pads the song uses. */
  pads: ReadonlySet<number>;
  /** What a chord is from this place on, in eighths, in order. */
  chords: readonly { pos: number; chord: ChordStep }[];
  /** Its whole length in eighths. */
  length: number;
}

const SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
const DO = list.do;
/** The pad of do: the first of the second row. */
export const DO_PAD = 4;
const BARS_A_PIECE = 2;

/** The step of the scale a pad is, 0 (do) to 6 (ti), and how many octaves up from the middle one. */
export function stepOf(pad: number): { step: number; octave: number } {
  const n = pad - DO_PAD;
  return { step: ((n % 7) + 7) % 7, octave: Math.floor(n / 7) };
}
/** The tone of a pad, the same in every song. */
export function midiOf(pad: number): number {
  const { step, octave } = stepOf(pad);
  return DO + SCALE[step] + 12 * octave;
}
/** A real keyboard's key as one of the pads, brought in by whole octaves; -1 for a black key. */
export function padOfMidi(midi: number): number {
  let m = midi;
  while (m < midiOf(0)) m += 12;
  while (m > midiOf(15)) m -= 12;
  for (let i = 0; i < 16; i++) if (midiOf(i) === m) return i;
  return -1;
}

/** One note as it is written: `5,:2`. */
export function readNote(token: string): { pad: number; midi: number; len: number } {
  const m = /^([1-7])([,'])?(?::(\d+(?:\.\d+)?))?$/.exec(token);
  if (!m) throw new Error(`not a note: "${token}"`);
  const pad = DO_PAD + Number(m[1]) - 1 + (m[2] === "," ? -7 : m[2] === "'" ? 7 : 0);
  if (pad < 0 || pad > 15) throw new Error(`no pad for "${token}"`);
  return { pad, midi: midiOf(pad), len: m[3] ? Number(m[3]) : 1 };
}

export interface RawSong { id: string; title: string; beats: number; beatUnits?: number; bpm: number; src: string[]; chords: string; phrases: string[] }

/** A song as the game walks it. Throws on a bar that does not add up: a wrong song never ships. */
export function readSong(raw: RawSong): Song {
  const beatUnits = raw.beatUnits ?? 2, bar = raw.beats * beatUnits;
  const notes: SongNote[] = [], pieces: Piece[] = [], phrases: { from: number; to: number }[] = [];
  let pos = 0, bars = 0;
  raw.phrases.forEach((line, phrase) => {
    const from = notes.length, written = line.split("|").map((b) => b.trim());
    for (let b = 0; b < written.length; b += BARS_A_PIECE) {
      const part = written.slice(b, b + BARS_A_PIECE), start = notes.length;
      for (const one of part) {
        const at = pos;
        for (const token of one.split(/\s+/)) {
          const n = readNote(token);
          notes.push({ ...n, pos, fresh: notes.at(-1)?.pad !== n.pad });
          pos += n.len;
        }
        if (Math.abs(pos - at - bar) > 1e-9) throw new Error(`${raw.id}: the bar "${one}" is ${pos - at} eighths, not ${bar}`);
        bars++;
      }
      pieces.push({ key: part.join(" | "), from: start, to: notes.length, phrase });
    }
    phrases.push({ from, to: notes.length });
  });
  const named = raw.chords.trim().split(/\s+/);
  if (named.length !== bars) throw new Error(`${raw.id}: ${named.length} chords for ${bars} bars`);
  const chords = named.flatMap((c, k) => c.split("/").map((x, h, all) => {
    if (!/^[145]$/.test(x)) throw new Error(`${raw.id}: no chord "${x}"`);
    return { pos: k * bar + (h * bar) / all.length, chord: Number(x) as ChordStep };
  }));
  return { id: raw.id, title: raw.title, bpm: raw.bpm, beats: raw.beats, beatUnits, notes, pieces, phrases, pads: new Set(notes.map((n) => n.pad)), chords, length: pos };
}

/** In this order for good: a song's number is its pad in the chooser, and new ones come after the last. */
export const SONGS: readonly Song[] = (list.songs as RawSong[]).map(readSong);

export function chordAt(song: Song, pos: number): ChordStep {
  let now = song.chords[0].chord;
  for (const c of song.chords) { if (c.pos > pos + 1e-9) break; now = c.chord; }
  return now;
}
