import { test } from "node:test";
import assert from "node:assert/strict";
import { SONGS } from "../../../songs.ts";
import { TRAIL, friend, portrait, shapeOf, trailArt, trailOf } from "./loypeArt.ts";

test("one lamp for each note, none on top of another, all clear of his pads", () => {
  for (const s of SONGS) {
    const p = trailOf(s);
    assert.equal(p.lamps.length, s.notes.length, s.id);
    assert.ok(p.r >= 20, `${s.id}: a lamp of ${p.r}`);
    for (const [i, l] of p.lamps.entries()) {
      assert.ok(l.x >= TRAIL.left && l.x <= TRAIL.right && l.y <= TRAIL.bottom, `${s.id} ${i}`);
      assert.ok(TRAIL.right + 142 <= 1176, "the fire and the bend end where his pads begin");
      const next = p.lamps[i + 1];
      if (next && next.row === l.row) assert.ok(Math.abs(next.x - l.x) >= 2 * p.r, `${s.id} ${i}: ${Math.abs(next.x - l.x)} for ${2 * p.r}`);
    }
  }
});

test("the creature has room to ski under the lamps, and the row above is over them", () => {
  for (const s of SONGS) {
    const p = trailOf(s), rows = [...new Set(p.lamps.map((l) => l.y))];
    assert.ok(p.tall >= 78, `${s.id}: ${p.tall}`);
    for (let k = 1; k < rows.length; k++) assert.ok(rows[k] - p.post - p.r > rows[k - 1], s.id);
  }
});

test("a longer note has more way after it, on the same row", () => {
  const s = SONGS[1], p = trailOf(s);   // Lisa: 1 2 3 4 5:2 5:2
  const gap = (i: number) => Math.abs(p.lamps[i + 1].x - p.lamps[i].x);
  assert.ok(gap(4) > gap(0));
  assert.ok(Math.abs(gap(0) - gap(1)) <= 1);
});

test("a lamp has its pad's shape; the low so is the same as the middle one, smaller", () => {
  assert.ok(shapeOf(1).includes(shapeOf(8)));
  assert.equal(new Set([4, 5, 6, 7, 8, 9, 10].map(shapeOf)).size, 7);
  for (const s of SONGS) assert.equal(trailArt(s, trailOf(s)).match(/class="lamp"/g)?.length, s.notes.length);
});

test("each song has a creature of its own", () => {
  assert.equal(new Set(SONGS.map((s) => portrait(s.id))).size, SONGS.length);
  for (const s of SONGS) assert.ok(friend(s.id).includes(`class="mo"`));
});
