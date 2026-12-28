import { test } from "node:test";
import assert from "node:assert/strict";
import { FOLLOW_MS, LampsShown, christmasIn, farFrom, lampThatWay, type RoomLamp } from "./roomLogic.ts";

const lamp = (k: string, on: boolean, over: Partial<RoomLamp> = {}): RoomLamp => ({ k, on, level: on ? 60 : 0, colour: null, ok: true, ...over });

test("a press shows at once, and holds while the lamp is on its way", () => {
  const l = new LampsShown();
  l.tell([lamp("roof", false), lamp("shelf", true)], 0);
  assert.equal(l.press("roof", 0), true, "it was off: ask for on");
  assert.deepEqual([l.show("roof", 1)!.on, l.show("roof", 1)!.level], [true, 100], "no level is known yet: as bright as the drawing goes");
  l.tell([lamp("roof", false), lamp("shelf", true)], 2000);
  assert.equal(l.show("roof", 2000)!.on, true, "an answer from before the lamp followed does not make it blink");
  l.tell([lamp("roof", true, { level: 30 })], 3000);
  assert.deepEqual([l.show("roof", 3000)!.level, l.until], [30, null], "it followed: what is true is shown");
  assert.equal(l.press("roof", 3100), false);
  assert.equal(l.press("roof", 3200), true, "pressed again before it answered: the other way");
});

test("a lamp that never follows goes back after five seconds, however often the server is asked", () => {
  const l = new LampsShown();
  l.tell([lamp("roof", true)], 0);
  l.press("roof", 0);
  for (let t = 1000; t < FOLLOW_MS; t += 1000) { l.tell([lamp("roof", true)], t); assert.equal(l.show("roof", t)!.on, false); assert.equal(l.until, FOLLOW_MS, "asking does not push it out"); }
  assert.equal(l.show("roof", FOLLOW_MS)!.on, true);
  l.tire(FOLLOW_MS);
  assert.equal(l.until, null);
});

test("a lamp without contact is not pressed, and one that loses it stops waiting", () => {
  const l = new LampsShown();
  l.tell([lamp("roof", false, { ok: false }), lamp("shelf", false)], 0);
  assert.equal(l.press("roof", 0), null);
  assert.equal(l.press("nothing", 0), null);
  l.press("shelf", 0);
  l.tell([lamp("shelf", false, { ok: false })], 100);
  assert.equal(l.show("shelf", 100)!.on, false);
});

test("the one button asks for the same of every lamp", () => {
  const l = new LampsShown();
  l.tell([lamp("roof", false), lamp("shelf", true)], 0);
  for (const x of l.all(0)) l.press(x.k, 0, false);
  assert.deepEqual(l.all(1).map((x) => x.on), [false, false]);
});

test("a press goes to the lamp that is drawn nearest", () => {
  const strip = [0, 20, 40, 60].map((x) => ({ left: x, right: x + 6, top: x / 2, bottom: x / 2 + 6 })), dome = [{ left: 30, right: 90, top: 60, bottom: 100 }];
  assert.equal(farFrom({ x: 50, y: 70 }, dome), 0);
  assert.ok(farFrom({ x: 43, y: 30 }, strip) < farFrom({ x: 43, y: 30 }, dome), "just under the strip, above the lamp whose place to press covers it");
  assert.equal(farFrom({ x: 0, y: 0 }, []), Infinity);
});

test("the arrows reach every lamp from every other, also where the places to press overlap", () => {
  // The middles of five lamps, as they lie in a drawing: two strips, two rows of cabinets and a lamp in the ceiling.
  const at = { bed: { x: 828, y: 273 }, desk: { x: 1059, y: 328 }, cabinets: { x: 928, y: 236 }, top: { x: 925, y: 191 }, roof: { x: 860, y: 311 } };
  const names = Object.keys(at) as (keyof typeof at)[];
  for (const start of names) {
    const seen = new Set([start]), todo = [start];
    while (todo.length) {
      const from = todo.pop()!, others = names.filter((n) => n !== from);
      for (const dir of ["left", "right", "up", "down"] as const) {
        const to = others[lampThatWay(at[from], others.map((n) => at[n]), dir)];
        if (to && !seen.has(to)) { seen.add(to); todo.push(to); }
      }
    }
    assert.equal(seen.size, names.length, `from ${start}: ${[...seen]}`);
  }
  assert.equal(lampThatWay({ x: 0, y: 0 }, [{ x: 5, y: 400 }], "right"), -1, "straight down is not to the right");
});

test("Christmas in the room is from 1 December to 13 January", () => {
  const at = (s: string) => christmasIn(new Date(`${s}T12:00:00`));
  assert.deepEqual(["2026-11-30", "2026-12-01", "2027-01-13", "2027-01-14", "2027-07-01"].map(at), [false, true, true, false, false]);
});
