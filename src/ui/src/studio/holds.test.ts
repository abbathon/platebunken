/** Holding a pad (holds.ts): node --test src/ui/src/studio/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BRIDGE_MS, LONGEST_MS, PadHolds } from "./holds.ts";

test("pressed, held, let go", () => {
  const h = new PadHolds();
  assert.equal(h.down(3, 0), true);
  assert.deepEqual(h.held, [3]);
  assert.equal(h.age(3, 500), 500);
  h.up(3, 1000);
  assert.deepEqual(h.tick(1000 + BRIDGE_MS - 1), [], "it could still be a repeat");
  assert.deepEqual(h.tick(1000 + BRIDGE_MS), [3]);
  assert.deepEqual(h.held, []);
});

test("NOTE REPEAT: a run of short hits is one hold", () => {
  const h = new PadHolds();
  h.down(5, 0);
  for (let t = 60; t < 1000; t += 120) { h.up(5, t); assert.deepEqual(h.tick(t + 30), []); assert.equal(h.down(5, t + 60), false); }
  assert.equal(h.age(5, 1000), 1000);
});

test("a lost note-off ends by itself, unless he bears down on the pad", () => {
  const h = new PadHolds();
  h.down(1, 0); h.down(2, 0);
  h.press(2, LONGEST_MS - 100);
  assert.deepEqual(h.tick(LONGEST_MS), [1]);
  assert.deepEqual(h.held, [2]);
});

test("the newest is last, and all of them go at once", () => {
  const h = new PadHolds();
  h.down(1, 0); h.down(2, 10); h.up(1, 20); h.tick(20 + BRIDGE_MS); h.down(1, 200);
  assert.deepEqual(h.held, [2, 1]);
  assert.deepEqual(h.clear(), [2, 1]);
  assert.deepEqual(h.held, []);
});
