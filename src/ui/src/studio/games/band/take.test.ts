// The band's audio clips as arithmetic (take.ts): his voice take, the record's loops, the pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SILENT_PEAK, peaks, recordLoops, stitch, takeWindow } from "./take.ts";

test("a take: a bar of count-in, then two bars, late by what he hears", () => {
  assert.deepEqual(takeWindow(10, 2, 0.05), { count: 10, from: 12.05, to: 16.05 });
});

test("stitch puts each block where it was heard, fades the ends, and keeps nothing from silence", () => {
  const rate = 1000;
  const loud = new Float32Array(100).fill(0.5);
  const out = stitch([{ t: 0.95, d: loud }, { t: 1.5, d: loud }], 1, 1, rate)!;
  assert.equal(out.length, 1000);
  assert.equal(out[0], 0, "faded in");
  assert.equal(out[49], 0.5, "the block that began before the take: its tail is kept");
  assert.equal(out[50], 0);
  assert.equal(out[550], 0.5);
  assert.equal(out[999], 0, "faded out");
  assert.equal(stitch([{ t: 1, d: new Float32Array(500).fill(SILENT_PEAK / 2) }], 1, 1, rate), null);
  assert.equal(stitch([], 1, 1, rate), null);
});

test("the record's four loops: bars 1, 3, 5, 7, or the last bar there is", () => {
  // 120 bpm: a bar is 2 s.
  assert.deepEqual(recordLoops({ duration: 16, bpm: 120, downbeat: 0 }), [0, 4, 8, 12]);
  assert.deepEqual(recordLoops({ duration: 5, bpm: 120, downbeat: 0.5 }), [0.5, 2.5, 2.5, 2.5]);
  assert.deepEqual(recordLoops({ duration: 1, bpm: 120, downbeat: 0 }), [0, 0, 0, 0], "less than a bar: the start, never a negative offset");
});

test("peaks: n bars, the loudest is 1, silence stays at 0", () => {
  const d = new Float32Array(800);
  d.fill(0.25, 0, 400); d.fill(-0.5, 400, 800);
  const p = peaks(d, 0, 800, 4);
  assert.deepEqual(p, [0.5, 0.5, 1, 1]);
  assert.deepEqual(peaks(new Float32Array(100), 0, 100, 2), [0, 0]);
});
