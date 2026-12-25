import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SPEED, MAX_TILT, Spin, dragged, type Turn } from "./globeSpin.ts";

test("the ground follows the finger", () => {
  const r = 400, [lon, lat] = dragged([0, 0], r * (Math.PI / 180) * 10, 0, r);
  assert.ok(Math.abs(lon - 10) < 1e-9 && lat === 0, "ten degrees of ground, ten degrees of turn");
  assert.ok(dragged([0, 0], 0, 50, r)[1] < 0, "pulled down, the north comes into view");
  assert.equal(Math.abs(dragged([0, 0], 0, 1e5, r)[1]), MAX_TILT, "never on its head");
});

const flick = (pxPerMs: number, ms = 120) => {
  const s = new Spin(); let rot: Turn = [0, 0]; s.hold();
  for (let t = 0; t <= ms; t += 8) { rot = dragged([0, 0], pxPerMs * t, 0, 400); s.note(t, rot); }
  return { s, rot, v: s.release(ms) };
};

test("a flick keeps it turning, and it slows until it settles", () => {
  const { s, rot, v } = flick(1.5);
  assert.ok(v[0] > 150 && s.turning);
  let r = rot, t = 0, was = r[0];
  while (s.turning && t < 20) { r = s.step(r, 1 / 60); t += 1 / 60; assert.ok(r[0] >= was, "the same way round, to the end"); was = r[0]; }
  assert.ok(t > 1.5 && t < 6, `it turned for ${t.toFixed(1)} s`);
  assert.ok(r[0] - rot[0] > 120, "a real spin, not a nudge");
});

test("a wild flick has a top speed, and a finger that stopped first is no flick", () => {
  assert.ok(Math.hypot(...flick(40).v) <= MAX_SPEED + 1e-6);
  const s = new Spin(); s.hold(); s.note(0, [0, 0]); s.note(40, [30, 0]); s.note(400, [30, 0]);
  assert.deepEqual(s.release(420), [0, 0]);
  const once = new Spin(); once.hold(); once.note(5, [0, 0]); assert.deepEqual(once.release(5), [0, 0], "a tap");
});

test("holding it again stops it", () => { const { s } = flick(2); assert.ok(s.turning); s.hold(); assert.ok(!s.turning); });
