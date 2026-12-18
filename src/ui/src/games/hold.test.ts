import { test } from "node:test";
import assert from "node:assert/strict";
import { backHeld, backTo, createHold } from "./hold.ts";

const pad = (...down: number[]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })) });

test("Select+Start together, or Home alone, is the way back; one of them is not", () => {
  assert.equal(backHeld([null, pad(8, 9)]), true);
  assert.equal(backHeld([pad(16)]), true);
  assert.equal(backHeld([pad(9)]), false);
  assert.equal(backHeld([pad(8), pad(9)]), false, "two children, one button each, is not the combo");
  assert.equal(backHeld([]), false);
});

test("a hold fires once when it is long enough, and starts over when let go", () => {
  const h = createHold(2000);
  assert.deepEqual(h.update(true, 0), { progress: 0, done: false });
  assert.equal(h.update(true, 1000).progress, 0.5);
  assert.deepEqual(h.update(true, 2000), { progress: 1, done: true });
  assert.equal(h.update(true, 2500).done, false, "once");
  h.update(false, 2600);
  assert.equal(h.update(true, 3000).progress, 0);
});

test("back goes to a path on this site, with the room to open", () => {
  assert.equal(backTo("/?profile=child_b&korarti=1"), "/?profile=child_b&korarti=1#spill");
  assert.equal(backTo("/#old"), "/#spill");
  assert.equal(backTo(null), "/#spill");
  assert.equal(backTo("https://evil.example/"), "/#spill");
  assert.equal(backTo("//evil.example/"), "/#spill");
  assert.equal(backTo("/\\evil.example"), "/#spill");
});
