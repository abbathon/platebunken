import { test } from "node:test";
import assert from "node:assert/strict";
import { nearest, type Box, type Dir } from "./keynav.ts";

const box = (x: number, y: number, w = 80, h = 80): Box => ({ x, y, w, h });
const go = (from: Box, boxes: Box[], dir: Dir) => nearest(from, boxes, dir);

test("an arrow follows its row before a nearer one out of line", () => {
  const from = box(0, 0);
  assert.equal(go(from, [box(100, 160), box(300, 0)], "right"), 1);
});

test("the nearest in line wins", () => {
  assert.equal(go(box(0, 0), [box(300, 0), box(100, 0)], "right"), 1);
  assert.equal(go(box(0, 400), [box(0, 0), box(0, 200)], "up"), 1);
});

test("nothing that way is -1, and what lies behind is never chosen", () => {
  const from = box(200, 200);
  assert.equal(go(from, [box(0, 200)], "right"), -1);
  assert.equal(go(from, [box(200, 0)], "down"), -1);
  assert.equal(go(from, [], "left"), -1);
});

test("a wide control on the row above is up, not to the right", () => {
  const from = box(0, 200);
  const wide = box(0, 0, 900, 80);
  assert.equal(go(from, [wide], "right"), -1);
  assert.equal(go(from, [wide], "up"), 0);
});

test("a diagonal neighbour is reached when it is all there is", () => {
  assert.equal(go(box(0, 0), [box(600, 500)], "right"), 0);
  assert.equal(go(box(0, 0), [box(600, 500)], "down"), 0);
});

test("a 4x4 field of pads: every pad is reached from every other, and an arrow undoes its opposite", () => {
  const pads = Array.from({ length: 16 }, (_, i) => box((i % 4) * 100, Math.floor(i / 4) * 100));
  const back: Record<Dir, Dir> = { left: "right", right: "left", up: "down", down: "up" };
  for (let i = 0; i < 16; i++) {
    const seen = new Set([i]), queue = [i];
    while (queue.length) {
      const at = queue.pop()!;
      for (const d of Object.keys(back) as Dir[]) {
        const n = go(pads[at]!, pads, d);
        if (n < 0) continue;
        assert.equal(go(pads[n]!, pads, back[d]), at, `${at} ${d} ${n} and back`);
        if (!seen.has(n)) { seen.add(n); queue.push(n); }
      }
    }
    assert.equal(seen.size, 16, `from ${i}`);
  }
});
