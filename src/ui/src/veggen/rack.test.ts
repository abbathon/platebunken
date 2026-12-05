import { test } from "node:test";
import assert from "node:assert/strict";
import { RACK_DRAWN, sleevePlace } from "./rack.ts";

test("the sleeve in front is square to her and drawn", () => {
  assert.deepEqual(sleevePlace(0), { transform: "translate3d(-50%, 0, 60px)", z: 100, drawn: true, focus: true });
});

test("the rack draws only the sleeves near the front, however big the crate", () => {
  const crate = Array.from({ length: 60 }, (_, i) => sleevePlace(i - 30));
  assert.equal(crate.filter((s) => s.drawn).length, 2 * RACK_DRAWN + 1);
  assert.equal(sleevePlace(RACK_DRAWN).drawn, true);
  assert.equal(sleevePlace(-(RACK_DRAWN + 1)).drawn, false);
});

test("sleeves lean away on both sides, the nearer ones on top", () => {
  assert.match(sleevePlace(1).transform, /calc\(-50% \+ 330px\).*rotateY\(-62deg\)/);
  assert.match(sleevePlace(-2).transform, /calc\(-50% \+ -442px\).*rotateY\(62deg\)/);
  assert.ok(sleevePlace(1).z > sleevePlace(2).z);
});
