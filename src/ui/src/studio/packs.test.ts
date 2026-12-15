/**
 * The packs made in the browser (packs.ts): how loud each pad comes out, and how much silence
 * is kept after it. The recipes need Web Audio, which node:test has not; samples.test.ts checks
 * the files they read.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PACK_PEAK, TAIL_FLOOR, normalise, tailLength } from "./packs.ts";

test("normalise brings the loudest sample to the pack peak, either sign, and keeps the shape", () => {
  const d = Float32Array.from([0.1, -0.4, 0.2]);
  normalise(d);
  assert.ok(Math.abs(Math.abs(d[1]) - PACK_PEAK) < 1e-6);
  assert.ok(d[1] < 0);
  assert.ok(Math.abs(d[0] / d[2] - 0.5) < 1e-6);
});

test("normalise leaves silence alone (no division by nothing)", () => {
  const d = new Float32Array(8);
  normalise(d);
  assert.deepEqual([...d], new Array(8).fill(0));
});

test("tailLength keeps the sound and 5 ms after it, and drops the silence", () => {
  const rate = 1000;                    // 5 ms = 5 samples
  const d = new Float32Array(100);
  d[0] = 0.8; d[19] = TAIL_FLOOR * 2;   // the last audible sample is 19
  assert.equal(tailLength(d, rate), 25);
});

test("tailLength never runs past the render, and a silent render keeps nothing", () => {
  const d = new Float32Array(10).fill(0.5);
  assert.equal(tailLength(d, 1000), 10);
  assert.equal(tailLength(new Float32Array(10), 1000), 0);
});
