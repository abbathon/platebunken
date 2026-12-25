import { test } from "node:test";
import assert from "node:assert/strict";
import { DOUBLE_MS, Fingers, NEAR_PX, kindOf, strayTap, swipeTurn } from "./touch.ts";

const sleeve = { dataset: { nav: "", key: "a:1", play: "1", record: "" }, className: "vg-cover" };
const song = { dataset: { nav: "", key: "t:4", track: "4" }, className: "vg-track" };

test("the second tap of a double tap does not play a song on the page the first one opened", () => {
  const first = { at: 1000, x: 500, y: 400, kind: kindOf(sleeve) };
  assert.equal(strayTap(first, { at: 1180, x: 506, y: 396 }, kindOf(song)), true);
  assert.equal(strayTap(first, { at: 1180, x: 506, y: 396 }, ""), true, "nor press what lay behind a sheet that closed");
});
test("a tap she means is hers: later, somewhere else, or on the same thing again", () => {
  const first = { at: 1000, x: 500, y: 400, kind: kindOf(sleeve) };
  assert.equal(strayTap(null, { at: 1000, x: 500, y: 400 }, kindOf(song)), false);
  assert.equal(strayTap(first, { at: 1000 + DOUBLE_MS, x: 500, y: 400 }, kindOf(song)), false);
  assert.equal(strayTap(first, { at: 1100, x: 500 + NEAR_PX, y: 400 }, kindOf(song)), false);
  const plus = { dataset: { volBy: "1" }, className: "vg-vol__end" };
  assert.equal(strayTap({ ...first, kind: kindOf(plus) }, { at: 1120, x: 500, y: 400 }, kindOf({ ...plus })), false, "louder, louder");
});
test("a thing is what its data attributes do, not which one of them it is", () => {
  assert.equal(kindOf({ dataset: { sleeve: "3" }, className: "bk-sleeve is-focus" }), kindOf({ dataset: { sleeve: "4" }, className: "bk-sleeve" }));
  assert.notEqual(kindOf(sleeve), kindOf(song));
  assert.equal(kindOf({ dataset: {}, className: "vg-way" }), "vg-way");
  assert.equal(kindOf(null), "");
});
test("a swipe turns the page the way the finger pulls it", () => {
  assert.equal(swipeTurn(-120, 10), 1);
  assert.equal(swipeTurn(120, -10), -1);
  assert.equal(swipeTurn(-40, 0), 0, "a tap that slid");
  assert.equal(swipeTurn(-80, 90), 0, "more down than sideways");
});
test("three fingers are three notes, and each ends with its own finger", () => {
  const f = new Fingers();
  assert.deepEqual([f.press(1, 60), f.press(2, 64), f.press(3, 67)].map((x) => x.down), [60, 64, 67]);
  assert.equal(f.lift(2), 64);
  assert.equal(f.lift(2), null);
  assert.equal(f.lift(1), 60);
  assert.equal(f.lift(3), 67);
});
test("a finger drawn along the keys leaves each for the next", () => {
  const f = new Fingers();
  f.press(1, 60);
  assert.deepEqual(f.press(1, 60), { down: null, up: null });
  assert.deepEqual(f.press(1, 62), { down: 62, up: 60 });
});
test("two fingers on one key are one note, and it lasts as long as one of them", () => {
  const f = new Fingers();
  f.press(1, 60);
  assert.deepEqual(f.press(2, 60), { down: null, up: null });
  assert.deepEqual(f.press(1, 62), { down: 62, up: null });
  assert.equal(f.lift(2), 60);
  f.clear();
  assert.equal(f.lift(1), null);
});
