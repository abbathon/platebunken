import { test } from "node:test";
import assert from "node:assert/strict";
import list from "./songs.json" with { type: "json" };
import { SONGS, chordAt, midiOf, padOfMidi, readNote, readSong, stepOf, type RawSong } from "./songs.ts";

const song = (id: string) => SONGS.find((s) => s.id === id)!;
const CHORD_TONES = { 1: [0, 4, 7], 4: [5, 9, 0], 5: [7, 11, 2, 5] } as const;

test("the notation: a step, an octave mark, a length in eighths", () => {
  assert.deepEqual(readNote("1"), { pad: 4, midi: 60, len: 1 });
  assert.deepEqual(readNote("5,:2"), { pad: 1, midi: 55, len: 2 });
  assert.deepEqual(readNote("1'"), { pad: 11, midi: 72, len: 1 });
  assert.deepEqual(readNote("2:0.5"), { pad: 5, midi: 62, len: 0.5 });
  for (const bad of ["8", "0", "1:", "1''", "3,,", "", "1:x", "2,", "6'"]) assert.throws(() => readNote(bad));
});

test("the layout never moves: plain rows, C major, do on pad 5, F3 to G5", () => {
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => midiOf(i)), [53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79]);
  assert.deepEqual([4, 8, 11, 1].map(stepOf), [{ step: 0, octave: 0 }, { step: 4, octave: 0 }, { step: 0, octave: 1 }, { step: 4, octave: -1 }]);
});

test("a real keyboard's white keys are the pads, in any octave; a black one is none", () => {
  for (let i = 0; i < 16; i++) assert.equal(padOfMidi(midiOf(i)), i);
  assert.equal(padOfMidi(48), 4);   // a C far down is still do
  assert.equal(midiOf(padOfMidi(96)) % 12, 0);
  assert.equal(padOfMidi(61), -1);
});

test("the five songs, in the order that is their pad for good", () => {
  assert.deepEqual(SONGS.map((s) => s.id), ["bjornen", "lisa", "bjelleklang", "mikkel", "fader"]);
  assert.equal(new Set(SONGS.map((s) => s.id)).size, SONGS.length);
  // As the research note counts them (§6.2): different pads, and notes.
  assert.deepEqual(SONGS.map((s) => [s.pads.size, s.notes.length]), [[5, 38], [6, 22], [5, 49], [7, 24], [7, 32]]);
});

test("every song is whole: the bars add up, the notes are on the pads, each says where it was read", () => {
  for (const s of SONGS) {
    assert.equal(s.length % (s.beats * s.beatUnits), 0, s.id);
    assert.equal(s.notes.reduce((a, n) => a + n.len, 0), s.length, s.id);
    for (const n of s.notes) assert.ok(n.pad >= 0 && n.pad <= 11, `${s.id}: pad ${n.pad}`);
    assert.ok((list.songs as RawSong[]).find((r) => r.id === s.id)!.src.length > 0, s.id);
  }
});

test("a bar that does not add up, or a bar without a chord, is an error and not a wrong song", () => {
  const ok: RawSong = { id: "x", title: "", beats: 2, bpm: 90, src: ["-"], chords: "1", phrases: ["1 1 1 1"] };
  assert.doesNotThrow(() => readSong(ok));
  assert.throws(() => readSong({ ...ok, phrases: ["1 1 1"] }), /3 eighths, not 4/);
  assert.throws(() => readSong({ ...ok, phrases: ["1 1 1 1 | 1:4"] }), /1 chords for 2 bars/);
  assert.throws(() => readSong({ ...ok, chords: "2" }), /no chord/);
});

test("the band is in the tune: at least half of every bar's melody belongs to its chord", () => {
  for (const s of SONGS) {
    const bar = s.beats * s.beatUnits;
    for (let b = 0; b * bar < s.length; b++) {
      let fits = 0;
      for (const n of s.notes) {
        if (n.pos < b * bar || n.pos >= (b + 1) * bar) continue;
        if ((CHORD_TONES[chordAt(s, n.pos)] as readonly number[]).includes(n.midi % 12)) fits += n.len;
      }
      assert.ok(fits >= bar / 2, `${s.id}, bar ${b + 1}: ${fits} of ${bar}`);
    }
  }
});

test("pieces are at most two bars, never over a phrase, and the same notes are the same piece", () => {
  for (const s of SONGS) {
    const bar = s.beats * s.beatUnits;
    let at = 0;
    for (const p of s.pieces) {
      assert.equal(p.from, at, s.id);
      at = p.to;
      const notes = s.notes.slice(p.from, p.to);
      assert.ok(notes.reduce((a, n) => a + n.len, 0) <= 2 * bar, s.id);
      const ph = s.phrases[p.phrase];
      assert.ok(p.from >= ph.from && p.to <= ph.to, s.id);
    }
    assert.equal(at, s.notes.length, s.id);
  }
  const keys = (id: string) => song(id).pieces.map((p) => p.key);
  const b = keys("bjornen");
  assert.equal(b.length, 6);
  assert.deepEqual(b.slice(0, 2), b.slice(4, 6));   // the first line and the last
  const f = keys("fader");
  for (let k = 0; k < 8; k += 2) assert.equal(f[k], f[k + 1]);   // everything twice
});

test("a repeated note is not one he has to find", () => {
  assert.deepEqual(song("bjornen").notes.slice(0, 6).map((n) => n.fresh), [true, false, false, true, true, false]);
});

test("a bar split between two chords is split in the middle", () => {
  const s = song("bjornen");   // bar 3 is 1/5
  assert.deepEqual([8, 9, 10, 11].map((p) => chordAt(s, p)), [1, 1, 5, 5]);
});
