// The band's generated clips (clips.ts): every style complete, every note in key, only samples we ship.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DRUM_FILES, STYLES, chordSteps, pent, step } from "./clips.ts";

const SAMPLES = fileURLToPath(new URL("../../../../public/studio/samples/", import.meta.url));

test("every drum the clips play is a licensed sample in public/studio/samples/drums", () => {
  for (const f of DRUM_FILES) assert.ok(existsSync(`${SAMPLES}drums/${f}`), f);
});

test("seven styles, each with four clips per track, every clip whole bars long", () => {
  assert.deepEqual(STYLES.map((s) => s.id), ["pop", "lofi", "disco", "folk", "hiphop", "punk", "metal"]);
  for (const s of STYLES) {
    for (const clips of [s.drums, s.bassClips, s.chords, s.melody]) {
      assert.equal(clips.length, 4, s.id);
      for (const c of clips) {
        assert.equal(c.len % 16, 0, `${s.id}: ${c.len} steps`);
        assert.ok(c.ev.length > 0, `${s.id}: an empty clip`);
        for (const e of c.ev) assert.ok(e.s >= 0 && e.s < c.len);
      }
    }
    assert.equal(s.prog.length, 4);
  }
});

test("scale steps and the pentatonic stay in the key", () => {
  const cMaj = { root: 60, minor: false }, aMin = { root: 57, minor: true };
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((d) => step(cMaj, d)), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.equal(step(aMin, 2), 60);
  assert.equal(step(aMin, -1), 55);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => pent(aMin, i)), [57, 60, 62, 64, 67, 69]);
  for (const s of STYLES) for (let bar = 0; bar < 8; bar++) for (const deg of chordSteps(s, bar)) {
    assert.ok([0, 2, 3, 5, 7, 8, 10].includes(((step(aMin, deg) - 57) % 12 + 12) % 12));
  }
});

test("the progression repeats every four bars, so any clip with any clip is in harmony", () => {
  for (const s of STYLES) assert.deepEqual(chordSteps(s, 1), chordSteps(s, 5));
});
