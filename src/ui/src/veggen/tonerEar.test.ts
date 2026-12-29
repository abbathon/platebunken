import { test } from "node:test";
import assert from "node:assert/strict";
import { BandEar, EDGES, PARTS, partsOf } from "./tonerEar.ts";

const DT = 0.03;
/** A band that moves in all its parts, and a room that colours it: every part by its own amount. */
const band = (t: number) => Float32Array.from({ length: PARTS }, (_, p) => 0.05 * (0.4 + 0.6 * Math.abs(Math.sin(t * (1.3 + p * 0.37) + p))));
const ROOM = [0.2, 0.9, 1.6, 0.7, 0.4, 1.1, 0.5, 0.3, 0.2];
const heard = (t: number) => band(t).map((x, p) => x * ROOM[p]);
/** She: two of the parts, a good deal over the band. */
const her = (x: Float32Array, loud: number) => x.map((v, p) => Math.hypot(v, p === 1 || p === 2 ? loud : p === 3 ? loud / 2 : 0));

test("the band alone is never her, however the room colours it", () => {
  const e = new BandEar();
  for (let t = 0; t < 60; t += DT) assert.equal(e.hear(heard(t), band(t), DT), false, `at ${t.toFixed(1)}`);
});

test("she is heard at once, and for a whole tune without a pause", () => {
  const e = new BandEar();
  let on = 0, n = 0;
  for (let t = 0; t < 60; t += DT) { const h = e.hear(t < 3 ? heard(t) : her(heard(t), 0.35), band(t), DT); if (t > 3.1) { n++; if (h) on++; } }
  assert.ok(on / n > 0.95, `${on} of ${n}`);
  for (let t = 60; t < 60.6; t += DT) e.hear(heard(t), band(t), DT);
  assert.equal(e.open, false, "and she is gone when she stops");
});

test("a quiet room with no band: a voice is a voice, and a hum is not", () => {
  const e = new BandEar(), none = new Float32Array(PARTS);
  for (let t = 0; t < 2; t += DT) assert.equal(e.hear(none.map(() => 0.0008), none, DT), false);
  assert.equal(e.hear(her(none, 0.1), none, DT), true);
});

test("a spectrum is put in its parts, and what lies outside them is left out", () => {
  const db = new Float32Array(1024).fill(-Infinity), hz = 24000 / 1024;
  db[Math.round(500 / hz)] = -20; db[Math.round(60 / hz)] = 0; db[Math.round(9000 / hz)] = 0;
  const p = partsOf(db, 48000), at = EDGES.findIndex((e, i) => 500 >= e && 500 < EDGES[i + 1]);
  assert.ok(Math.abs(p[at] - 0.1) < 1e-6); assert.equal(p.filter((x) => x > 0).length, 1);
});
