/**
 * The learning games stay in the record's key: the count climbs its scale, a letter creature
 * sings a note of its chord. Pure (tested in progress.test.ts); the timing helpers that need the
 * audio clock are in stage.ts.
 */
import { STYLES } from "../sound.ts";

/** C major, for a record whose chords are not known. */
const C = [[60, 64, 67]];

/**
 * The record's chords, one per bar (MIDI notes). A demo beat has its own (sound.ts STYLES); his
 * record's own sound from the tape has none known, so C: the notes are then in C over his
 * record, which is the price of not analysing its harmony.
 */
export function chordsOf(song: { name: string }): number[][] {
  return (STYLES as Record<string, { chords: number[][] } | undefined>)[song.name]?.chords ?? C;
}

/** Ten steps of the record's major pentatonic, around middle C: one per count. */
export function countScale(chords: readonly (readonly number[])[]): number[] {
  const c = chords[0];
  const minor = c.length > 1 && c[1] - c[0] === 3;
  const pc = (c[0] + (minor ? 3 : 0)) % 12;
  const base = 60 + (pc > 6 ? pc - 12 : pc);
  return [0, 2, 4, 7, 9, 12, 14, 16, 19, 21].map((s) => base + s);
}
