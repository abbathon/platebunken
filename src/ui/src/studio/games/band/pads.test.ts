// The band's JP-1 map (pads.ts): no dead pads, no dead knobs, a stable bank 2 (QC 2026-12-04).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FINGER_DRUMS, cutoffOf, keyNote, knobOfTempo, knobTarget, padLook, padTarget, tempoOf, tracksOfBank, type BandNow } from "./pads.ts";
import { kindsFor, type TrackKind } from "./grid.ts";

const MIC = kindsFor(true), NOMIC = kindsFor(false);
const kindOf = (kinds: TrackKind[], t: ReturnType<typeof padTarget>) => (t.type === "cell" || t.type === "mute" ? kinds[t.track] : t.type);

test("the band: his voice only with the microphone, the record always last", () => {
  assert.deepEqual(MIC, ["drums", "bass", "chords", "melody", "voice", "record"]);
  assert.deepEqual(NOMIC, ["drums", "bass", "chords", "melody", "record"]);
});

test("bank 1: the four core tracks, bottom pad row = bottom clip row", () => {
  assert.deepEqual(padTarget(MIC, 0, 0), { type: "cell", track: 0, row: 3 });
  assert.deepEqual(padTarget(MIC, 0, 15), { type: "cell", track: 3, row: 0 });
  assert.deepEqual(padTarget(NOMIC, 0, 6), { type: "cell", track: 2, row: 2 });
});

test("bank 2: a column plays the same kind of track with or without the mic", () => {
  for (let i = 0; i < 16; i++) {
    const withMic = padTarget(MIC, 1, i), without = padTarget(NOMIC, 1, i);
    if (without.type === "cell") assert.equal(kindOf(NOMIC, without), kindOf(MIC, withMic));
  }
  assert.equal(kindOf(MIC, padTarget(MIC, 1, 0)), "voice");
  assert.equal(kindOf(MIC, padTarget(MIC, 1, 1)), "record");
  assert.equal(kindOf(NOMIC, padTarget(NOMIC, 1, 1)), "record");
});

test("no dead pads: a pad without a track is a finger drum, in every bank", () => {
  for (const kinds of [MIC, NOMIC]) {
    for (let bank = 0; bank < 3; bank++) for (let i = 0; i < 16; i++) {
      const t = padTarget(kinds, bank, i);
      if (t.type === "cell" || t.type === "mute") assert.ok(t.track >= 0 && t.track < kinds.length);
      if (t.type === "drum") assert.equal(t.name, FINGER_DRUMS[i]);
      if (t.type === "style") assert.ok(t.index >= 0 && t.index < 4);
    }
  }
  // Without the mic, the voice column and the two empty columns drum.
  assert.equal(padTarget(NOMIC, 1, 0).type, "drum");
  assert.equal(padTarget(NOMIC, 1, 2).type, "drum");
  assert.equal(padTarget(NOMIC, 1, 3).type, "drum");
  assert.equal(padTarget(MIC, 1, 2).type, "drum");
});

test("bank 3: rows, mutes by kind, styles", () => {
  assert.deepEqual(padTarget(MIC, 2, 2), { type: "scene", row: 2 });
  assert.deepEqual(padTarget(MIC, 2, 13), { type: "style", index: 1 });
  assert.equal(kindOf(MIC, padTarget(MIC, 2, 4)), "drums");
  assert.equal(kindOf(MIC, padTarget(MIC, 2, 8)), "voice");
  assert.equal(kindOf(NOMIC, padTarget(NOMIC, 2, 9)), "record");
  assert.equal(padTarget(NOMIC, 2, 8).type, "drum");
});

test("tracksOfBank rings only columns that play", () => {
  assert.deepEqual(tracksOfBank(NOMIC, 0), [0, 1, 2, 3]);
  assert.deepEqual(tracksOfBank(NOMIC, 1), [4]);
  assert.deepEqual(tracksOfBank(MIC, 1), [4, 5]);
  assert.deepEqual(tracksOfBank(MIC, 2), []);
});

test("keyNote: every key lands on the key's pentatonic, near where it was played", () => {
  const am = { root: 57, minor: true };
  for (let n = 30; n < 100; n++) {
    const k = keyNote(n, am);
    assert.ok([0, 3, 5, 7, 10].includes((k - 57 + 120) % 12), `note ${n} → ${k}`);
    assert.ok(k >= 46 && k <= 86);
  }
  assert.equal(keyNote(60, am), 60);   // C is in A minor pentatonic
  assert.equal(keyNote(61, am), 60);   // C# → C (tie goes down: C and D are both 1 away)
  assert.equal(keyNote(60, { root: 60, minor: false }), 60);
  assert.equal(keyNote(65, { root: 60, minor: false }), 64);
});

test("no dead knobs: 1–6 volumes by kind, a missing track turns the band, 7 tempo, 8 filter", () => {
  assert.deepEqual(knobTarget(MIC, 0), { type: "volume", track: 0 });
  assert.deepEqual(knobTarget(MIC, 4), { type: "volume", track: 4 });
  assert.deepEqual(knobTarget(MIC, 5), { type: "volume", track: 5 });
  // Without the mic, knob 6 is still the record (now track 4), and knob 5 the whole band.
  assert.deepEqual(knobTarget(NOMIC, 5), { type: "volume", track: 4 });
  assert.deepEqual(knobTarget(NOMIC, 4), { type: "band" });
  assert.deepEqual(knobTarget(MIC, 6), { type: "tempo" });
  assert.deepEqual(knobTarget(MIC, 7), { type: "filter" });
  assert.deepEqual(knobTarget(MIC, 8), { type: "none" });
  for (const kinds of [MIC, NOMIC]) for (let k = 0; k < 8; k++) assert.notEqual(knobTarget(kinds, k).type, "none");
});

test("tempo and filter knobs: clamped ranges, round trip", () => {
  assert.equal(tempoOf(0), 80);
  assert.equal(tempoOf(1), 150);
  assert.equal(tempoOf(2), 150);
  assert.equal(tempoOf(knobOfTempo(120)), 120);
  assert.equal(knobOfTempo(200), 1);
  assert.equal(Math.round(cutoffOf(0)), 300);
  assert.equal(Math.round(cutoffOf(1)), 18000);
  assert.ok(cutoffOf(0.5) > cutoffOf(0.4));
});

test("a pad's light: its clip playing, waiting for the bar, there, or nothing", () => {
  const lane = (kind: TrackKind, slots: number[], playing = -1, queued?: number) => ({ kind, slots: [0, 1, 2, 3].map((r) => (slots.includes(r) ? {} : null)), playing, queued });
  const band: BandNow = {
    tracks: [lane("drums", [0, 1, 2, 3], 3), lane("bass", [3], 3, -1), lane("chords", [3], -1, 3), lane("melody", [0]), lane("voice", []), lane("record", [0])],
    audible: (i) => i !== 0, style: 2,
  };
  const row = (bank: number, from: number) => [0, 1, 2, 3].map((k) => padLook(band, bank, from + k).look);
  assert.deepEqual(row(0, 0), ["on", "here", "try", "dark"], "playing, stopping at the bar, waiting for it, empty");
  assert.deepEqual(padLook(band, 1, 0), { track: 4, look: "here" }, "his voice's empty place records");
  assert.deepEqual(padLook(band, 1, 3), { track: null, look: "here" }, "a drum under every pad with no track");
  assert.deepEqual(row(2, 12), ["here", "here", "on", "here"], "the style that is on");
  assert.deepEqual(row(2, 4), ["here", "on", "here", "here"], "muted is not lit");
});
