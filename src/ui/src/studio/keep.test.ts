// What the studio keeps on the server: the audio's shape on the way (keep.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { KEEP_RATE, fromS16, shrink, toS16 } from "./keep.ts";

test("48 kHz stereo goes as 24 kHz mono, each pair of samples and both channels averaged", () => {
  const l = Float32Array.from([1, 1, 0.5, 0.5, 0.2]), r = Float32Array.from([0, 0, 0.5, 0.5, 0.2]);
  const s = shrink([l, r], 48_000);
  assert.equal(s.rate, KEEP_RATE);
  assert.deepEqual([...s.samples], [0.5, 0.5]);
});

test("44.1 kHz halves to 22.05 kHz; a rate at or under 24 kHz is kept as it is", () => {
  assert.equal(shrink([new Float32Array(10)], 44_100).rate, 22_050);
  assert.equal(shrink([new Float32Array(10)], 44_100).samples.length, 5);
  assert.equal(shrink([new Float32Array(10)], 16_000).rate, 16_000);
  assert.equal(shrink([new Float32Array(10)], 16_000).samples.length, 10);
});

test("s16 there and back is the same sound, clipped at full scale", () => {
  const x = Float32Array.from([0, 0.5, -0.5, 2, -2]);
  const back = fromS16(toS16(x).buffer);
  assert.equal(back.length, 5);
  assert.ok(Math.abs(back[1] - 0.5) < 1e-3);
  assert.ok(Math.abs(back[3] - 1) < 1e-3 && Math.abs(back[4] + 1) < 1e-3);
});
