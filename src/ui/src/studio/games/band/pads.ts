/**
 * What the JP-1 does in the band (band.ts), as pure maps so they are tested (pads.test.ts).
 *
 * The pads, bank by bank (QC 2026-12-04, on the prototype):
 *   - Bank 1 is always the four core tracks: drums, bass, chords, melody. A column of pads is a
 *     column of the grid, the bottom pad row the bottom clip row, so his hand and the screen
 *     agree.
 *   - Bank 2's columns belong to fixed track kinds (his voice, his record), so a pad plays the
 *     same track whether or not the microphone is there. A pad whose track is not on screen
 *     (no microphone, or a column the band does not have) is never dead: it is a drum hit, and
 *     the drummer plays it.
 *   - Bank 3: the bottom row starts the four rows (scenes), rows 2–3 mute a track (the same
 *     kinds as banks 1–2), the top row picks the first four styles.
 *
 * The eight knobs: 1–6 the tracks' volumes (in the same fixed order, so knob 5 is always his
 * voice), 7 the tempo, 8 a filter over the whole band. A volume knob whose track is not there
 * turns the whole band up and down instead: no knob does nothing.
 */
import type { Look } from "../../padLights.ts";
import type { TrackKind } from "./grid.ts";

/** Bank 1's columns, then bank 2's, as track kinds (null: no track there). */
export const BANK_KINDS: readonly (TrackKind | null)[] = ["drums", "bass", "chords", "melody", "voice", "record", null, null];

/** A finger drum under every pad that has no track: pad 0 bottom-left, rows going up. */
export const FINGER_DRUMS = [
  "kick.flac", "snare.flac", "hat-closed.flac", "clap.ogg",
  "tom-lo.flac", "tom-mid.flac", "tom-hi.flac", "hat-open.flac",
  "cowbell.flac", "wood.flac", "tambourine.ogg", "shaker.ogg",
  "crash.flac", "ride.flac", "snap.flac", "triangle.flac",
] as const;

export type PadTarget =
  | { type: "cell"; track: number; row: number }
  | { type: "drum"; name: string }
  | { type: "scene"; row: number }
  | { type: "mute"; track: number }
  | { type: "style"; index: number };

/** Pad i (bottom-left first) → its column within the bank and the grid's row (0 = top). */
export const cellOfPad = (i: number) => ({ col: i % 4, row: 3 - Math.floor(i / 4) });

/** How the band stands, as far as a pad's light can say it. */
export interface BandNow {
  tracks: readonly { kind: TrackKind; slots: readonly unknown[]; playing: number; queued: number | undefined }[];
  audible(track: number): boolean;
  /** Which of the styles is on. */
  style: number;
}

/**
 * What pad `index` of `bank` shows (../../lights.ts): the track whose colour it wears (null: none),
 * and how it stands. A clip that plays is lit, one that waits for the bar breathes, an empty place is
 * dark; his voice's empty place is not, for a hit there records.
 */
export function padLook(band: BandNow, bank: number, index: number): { track: number | null; look: Look } {
  const p = padTarget(band.tracks.map((t) => t.kind), bank, index);
  if (p.type === "style") return { track: null, look: p.index === band.style ? "on" : "here" };
  if (p.type !== "cell" && p.type !== "mute") return { track: null, look: "here" };
  const t = band.tracks[p.track];
  if (p.type === "mute") return { track: p.track, look: t.playing >= 0 && band.audible(p.track) ? "on" : "here" };
  if (t.queued === p.row) return { track: p.track, look: "try" };
  if (t.playing === p.row && t.queued !== -1) return { track: p.track, look: "on" };
  return { track: p.track, look: t.slots[p.row] || t.kind === "voice" ? "here" : "dark" };
}

/** The track index of the kind at slot `k` of BANK_KINDS, or -1 if it is not in the band. */
function trackAt(kinds: readonly TrackKind[], k: number): number {
  const kind = BANK_KINDS[k];
  return kind ? kinds.indexOf(kind) : -1;
}

/** What pad `index` of `bank` does, given the band's tracks now. */
export function padTarget(kinds: readonly TrackKind[], bank: number, index: number): PadTarget {
  const { col, row } = cellOfPad(index);
  const drum = { type: "drum", name: FINGER_DRUMS[index] ?? FINGER_DRUMS[0] } as const;
  if (bank === 0 || bank === 1) {
    const track = trackAt(kinds, bank * 4 + col);
    return track >= 0 ? { type: "cell", track, row } : drum;
  }
  const fromBottom = Math.floor(index / 4);
  if (fromBottom === 0) return { type: "scene", row: col };
  if (fromBottom === 3) return { type: "style", index: col };
  const track = trackAt(kinds, (fromBottom - 1) * 4 + col);
  return track >= 0 ? { type: "mute", track } : drum;
}

/** The tracks a bank plays clips on: the grid columns to ring while the JP-1 is on that bank. */
export function tracksOfBank(kinds: readonly TrackKind[], bank: number): number[] {
  if (bank !== 0 && bank !== 1) return [];
  const out: number[] = [];
  for (let col = 0; col < 4; col++) { const t = trackAt(kinds, bank * 4 + col); if (t >= 0) out.push(t); }
  return out;
}

/**
 * A key on the keyboard → the nearest note of the key's pentatonic scale (ties go down), so
 * every key sounds right with the band; folded into a range the melody instruments carry.
 */
export function keyNote(note: number, key: { root: number; minor: boolean }, lo = 48, hi = 84): number {
  const sc = key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  let n = note;
  while (n < lo) n += 12;
  while (n > hi) n -= 12;
  for (let d = 0; d <= 6; d++) {
    for (const c of [n - d, n + d]) if (sc.includes((((c - key.root) % 12) + 12) % 12)) return c;
  }
  return n;
}

export type KnobTarget =
  | { type: "volume"; track: number }
  /** The whole band's level: a volume knob whose track is not in the band. */
  | { type: "band" }
  | { type: "tempo" }
  | { type: "filter" }
  /** Past the eighth knob: not this mode's. */
  | { type: "none" };

/** What knob `index` (0-based) turns, given the band's tracks now. */
export function knobTarget(kinds: readonly TrackKind[], index: number): KnobTarget {
  if (index < 0 || index > 7) return { type: "none" };
  if (index === 6) return { type: "tempo" };
  if (index === 7) return { type: "filter" };
  const track = trackAt(kinds, index);
  return track >= 0 ? { type: "volume", track } : { type: "band" };
}

/** The tempo knob's range (research 19 §4: children's own tapping range, clamped). */
export const TEMPO_MIN = 80, TEMPO_MAX = 150;
/** Knob position 0..1 → bpm, and back. */
export const tempoOf = (v: number): number => Math.round(TEMPO_MIN + Math.max(0, Math.min(1, v)) * (TEMPO_MAX - TEMPO_MIN));
export const knobOfTempo = (bpm: number): number => Math.max(0, Math.min(1, (bpm - TEMPO_MIN) / (TEMPO_MAX - TEMPO_MIN)));

/** The filter knob 0..1 → the band's low-pass cutoff in Hz: 300 Hz (under a blanket) to 18 kHz (open). */
export const cutoffOf = (v: number): number => 300 * 60 ** Math.max(0, Math.min(1, v));
