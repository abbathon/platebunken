import { test } from "node:test";
import assert from "node:assert/strict";
import type { PadLike } from "../gamepad.ts";
import { createPlayers, keyButton } from "./players.ts";

const pad = (down: number[], o: Partial<PadLike> & { x?: number; y?: number } = {}): PadLike => ({
  id: o.id ?? "pad", index: o.index ?? 0, mapping: o.mapping ?? "standard", axes: [o.x ?? 0, o.y ?? 0, 0, 0],
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })),
});
const say = (r: { pressed: { player: number; button: number; value: number }[] }) => r.pressed.map((p) => `${p.player}:${p.button}${p.value ? "" : "^"}`).join(" ");

test("the buttons go by place, and none is dead on a console with two", () => {
  const nes = createPlayers("nes"), md = createPlayers("genesis");
  nes.look([pad([])]); md.look([pad([])]);
  assert.equal(say(nes.look([pad([0, 1])])), "0:0 0:8", "lower is B, right is A");
  assert.equal(say(nes.look([pad([2, 3])])), "", "left is B too, and upper A: nothing changed");
  assert.equal(say(nes.look([pad([])])), "0:0^ 0:8^");
  assert.equal(say(md.look([pad([2, 3])])), "0:1 0:9", "a console with more has them apart");
});

test("what is held when the pad turns up is no press until it is let go", () => {
  const p = createPlayers("nes");
  assert.equal(say(p.look([pad([9], { x: -1 })])), "");
  assert.equal(say(p.look([pad([], { x: -1 })])), "", "a stick that rests to one side is not a direction");
  assert.equal(say(p.look([pad([9], { x: -1 })])), "0:3");
});

test("the stick is the cross, on a slant too, and does not flicker at the edge", () => {
  const p = createPlayers("nes");
  p.look([pad([])]);
  assert.equal(say(p.look([pad([], { x: 0.8, y: -0.8 })])), "0:7 0:4");
  assert.equal(say(p.look([pad([], { x: 0.4, y: -0.4 })])), "");
  assert.equal(say(p.look([pad([], { x: 0.2, y: 0 })])), "0:7^ 0:4^");
});

test("the first pad to press is player one, and one that goes away says so and frees its place", () => {
  const p = createPlayers("nes"), a = (d: number[]) => pad(d, { index: 0, id: "a" }), b = (d: number[]) => pad(d, { index: 1, id: "b" });
  p.look([a([]), b([])]);
  assert.equal(say(p.look([a([]), b([0])])), "0:0", "the one that lies still is nobody");
  assert.equal(say(p.look([a([0]), b([0])])), "1:0");
  const gone = p.look([a([0])]);
  assert.equal(gone.lost, true); assert.equal(say(gone), "0:0^");
  assert.equal(p.look([a([0])]).lost, false, "said once");
  p.look([a([0]), pad([], { index: 2, id: "c" })]);
  assert.equal(say(p.look([a([0]), pad([1], { index: 2, id: "c" })])), "0:8");
});

test("something that is no pad is nobody", () => {
  const p = createPlayers("nes"), sensor = (d: number[]) => pad(d, { mapping: "", id: "sensor" });
  p.look([sensor([])]);
  assert.equal(say(p.look([sensor([0])])), "");
});

test("letting go of everything: what is still held waits until it has been let go", () => {
  const p = createPlayers("snes");
  p.look([pad([])]); p.look([pad([0, 15])]);
  assert.deepEqual(p.release().map((x) => [x.button, x.value]), [[0, 0], [7, 0]]);
  assert.equal(say(p.look([pad([0, 15])])), "");
  p.look([pad([])]);
  assert.equal(say(p.look([pad([0])])), "0:0");
});

test("the keyboard, by where the keys sit", () => {
  assert.equal(keyButton("nes", "KeyX"), 8); assert.equal(keyButton("nes", "KeyZ"), 0);
  assert.equal(keyButton("nes", "KeyA"), 0); assert.equal(keyButton("snes", "KeyA"), 1);
  assert.equal(keyButton("nes", "Enter"), 3); assert.equal(keyButton("nes", "KeyP"), null); assert.equal(keyButton("nes", "constructor"), null);
});
