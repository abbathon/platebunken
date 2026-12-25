/** A gamepad as keys (gamepad.ts): what counts as a press, and all that must not. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPads, HER_PAD, HIS_PAD, isPad, type PadLike, type PadMap } from "./gamepad.ts";

const pad = (down: number[] = [], axes: number[] = [0, 0], over: Partial<PadLike> = {}): PadLike =>
  ({ id: "pad", index: 0, mapping: "standard", axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })), ...over });

/** Looks every 16 ms, as the page does. Keys down as they are, repeats with a +, keys up with a ^. */
function rig(map: PadMap = HIS_PAD) {
  const step = createPads(map);
  let now = 1000;
  return (pads: (PadLike | null)[], ms = 16, on = true): string => {
    const out: string[] = [];
    for (let t = 0; t < ms; t += 16) { now += 16; for (const e of step(pads, now, on)) out.push(e.type === "keyup" ? `^${e.key}` : e.repeat ? `+${e.key}` : e.key); }
    return out.join(" ");
  };
}

test("each button is its key, once, and is let go", () => {
  for (const [b, key] of Object.entries(HIS_PAD)) {
    const look = rig();
    look([pad()]);
    assert.equal(look([pad([Number(b)])], 200), key, `button ${b}`);
    assert.equal(look([pad()], 100), `^${key}`);
  }
  const hers = rig(HER_PAD);
  hers([pad()]);
  assert.equal(hers([pad([1])]), "Enter", "A is the lower or the right one, by who made the pad: both choose");
  assert.equal(hers([pad([3])], 100), "^Enter", "a button that is nothing in her room");
  assert.equal(hers([pad([8])], 100), "Escape");
});

test("held: a direction and the volume go on, and nothing else does", () => {
  const look = rig();
  look([pad()]);
  assert.equal(look([pad([13])], 1000), "ArrowDown +ArrowDown +ArrowDown +ArrowDown");
  look([pad()], 100);
  assert.match(look([pad([5])], 1000), /^\+ \+\+/);
  look([pad()], 100);
  for (const b of [0, 8, 2]) { assert.equal(look([pad([b])], 5000), HIS_PAD[b], `button ${b}`); look([pad()], 100); }
  assert.equal(look([pad([15])], 120_000).split(" ").length, 41, "a direction that is never let go stops by itself");
});

test("a button that is down when the pad turns up, or when the page begins to listen, is no press", () => {
  const look = rig();
  assert.equal(look([pad([9])], 500), "", "START wakes the pad");
  assert.equal(look([pad()], 50), "");
  assert.equal(look([pad([9])]), "Enter");
  assert.equal(look([pad([9])], 16, false), "^Enter", "the page stops listening: it is let go");
  assert.equal(look([pad([9])], 500), "", "and held still when it listens again, it is no new press");
  assert.equal(look([pad()], 50) + look([pad([9])]), "Enter");
  assert.equal(look([null], 50), "^Enter", "the pad went flat");
  assert.equal(look([pad([8, 9])], 500), "", "Select and Start, still held after leaving a game");
});

test("nobody listens: nothing comes, whatever is pressed", () => {
  const look = rig();
  look([pad()], 100, false);
  assert.equal(look([pad([0])], 1000, false) + look([pad()], 100, false) + look([pad([13])], 1000, false), "");
});

test("a stick that rests to one side is no direction, and the cross works beside it", () => {
  const look = rig(), crooked = [-0.9, 0.1];
  assert.equal(look([pad([], crooked)], 3000), "");
  assert.equal(look([pad([15], crooked)], 200), "ArrowRight");
  assert.equal(look([pad([], crooked)], 100), "^ArrowRight");
  assert.equal(look([pad([0], crooked)]), "Enter");
});

test("the stick: one direction at a time, and no trembling at the edge", () => {
  const look = rig();
  look([pad()]);
  assert.equal(look([pad([], [0.5, 0])], 200), "", "not far enough");
  assert.equal(look([pad([], [0.8, 0.7])], 100), "ArrowRight", "the way it leans most");
  assert.equal(look([pad([], [0.55, 0])], 100) + look([pad([], [0.62, 0])], 100), "", "still the same press");
  assert.equal(look([pad([], [0.1, 0])], 50), "^ArrowRight");
});

test("a thumb on two directions of the cross is one of them", () => {
  const look = rig();
  look([pad()]);
  assert.equal(look([pad([15])], 100), "ArrowRight");
  assert.equal(look([pad([15, 12])], 100), "", "the other waits");
  assert.equal(look([pad([12])], 48) + look([pad()], 100), "^ArrowRight", "it lifted a little unevenly");
  look([pad([15])], 100); look([pad([15, 12])], 100);
  assert.equal(look([pad([12])], 200), "^ArrowRight ArrowUp", "it rolled over to the other, and stayed");
  look([pad()], 100);
  assert.equal(look([pad([15])], 50) + "|" + look([pad()], 32) + "|" + look([pad([12])], 32), "ArrowRight|^ArrowRight|ArrowUp", "a quick one after the other does not wait");
});

test("two pads steer the same light, and what is no pad is not listened to", () => {
  const look = rig(), two = (a: number[], b: number[]) => [pad(a), pad(b, [0, 0], { index: 1, id: "the other" })];
  look(two([], []));
  assert.equal(look(two([], [13])), "ArrowDown");
  assert.equal(look(two([0], [])), "^ArrowDown Enter");
  assert.equal(look(two([0], [0])), "", "both on the same: one press");
  const sensor = pad([], [0, 0], { mapping: "", index: 0, id: "sensor" });
  assert.equal(isPad(sensor), false);
  const alone = rig();
  alone([sensor, pad([], [0, 0], { index: 1 })]);
  assert.equal(alone([{ ...sensor, axes: [1, 1], buttons: [{ pressed: true }] }, pad([13], [0, 0], { index: 1 })]), "ArrowDown");
});
