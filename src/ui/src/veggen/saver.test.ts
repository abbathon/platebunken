import { test } from "node:test";
import assert from "node:assert/strict";
import { CLEAR_BELOW, CLOCK_STAY_MS, SAVER_COVERS, clockSpot, saverDrift, saverPicks, saverStill } from "./saver.ts";

const rec = (i: number, art = true) => ({ uri: `album:${i}`, cover: art ? { lg: `/cover/${i}.jpg` } : null });
const wall = (n: number) => Array.from({ length: n }, (_, i) => rec(i));
const nums = (t: string) => (t.match(/-?[\d.]+(?=px|deg)/g) ?? []).map(Number);

test("the drift takes only records with a cover, each picture once", () => {
  const w = [rec(1), rec(2, false), rec(3), { uri: "album:3b", cover: { lg: "/cover/3.jpg" } }];
  assert.deepEqual(saverPicks(w, 0).map((a) => a.uri), ["album:1", "album:3"]);
  assert.deepEqual(saverPicks([rec(1, false)], 0), []);
  assert.deepEqual(saverPicks([], 3), []);
});

test("a small wall drifts whole; a big one shows the next window each round, so all of it comes by", () => {
  assert.equal(saverPicks(wall(4), 7).length, 4);
  const big = wall(20);
  assert.equal(saverPicks(big, 0).length, SAVER_COVERS);
  const seen = new Set<string>();
  for (let r = 0; r < 3; r++) for (const a of saverPicks(big, r)) seen.add(a.uri);
  assert.equal(seen.size, 20);
  assert.notDeepEqual(saverPicks(big, 0), saverPicks(big, 1));
});

test("never more drifting layers than the cap, whatever she has", () => {
  assert.equal(saverDrift(40, 1280, 720).length, SAVER_COVERS);
  assert.equal(saverDrift(0, 1280, 720).length, 0);
});

test("every cover crosses the whole room, right to left, starting and ending off screen", () => {
  for (const d of saverDrift(SAVER_COVERS, 1280, 720, 2)) {
    const [x0] = nums(d.frames[0]), [x1] = nums(d.frames[2]);
    assert.ok(x0 >= 1280, `starts at ${x0}`);
    assert.ok(x1 + d.size <= 0, `ends at ${x1}`);
    assert.ok(d.delay <= 0 && -d.delay < d.duration);
  }
});

test("covers stay in the upper room, top to bottom, and never drift behind the clock", () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768]]) {
    for (let round = 0; round < 24; round++) {
      for (const d of saverDrift(SAVER_COVERS, w, h, round)) {
        for (const f of d.frames) {
          const [, y] = nums(f);
          assert.ok(y >= 0 && y + d.size <= h * CLEAR_BELOW, `round ${round}: y ${y} size ${d.size}`);
        }
      }
    }
  }
});

test("far covers are smaller, dimmer and slower than near ones", () => {
  const ds = saverDrift(3, 1280, 720);
  const near = ds.find((d) => d.z === 3)!, far = ds.find((d) => d.z === 1)!;
  assert.ok(far.size < near.size && far.light < near.light && far.duration > near.duration);
});

test("covers at one depth are spread along the crossing, never on top of each other", () => {
  const ds = saverDrift(SAVER_COVERS, 1280, 720).filter((d) => d.z === 3);
  const phases = ds.map((d) => -d.delay / d.duration).sort((a, b) => a - b);
  const travel = nums(ds[0].frames[0])[0] - nums(ds[0].frames[2])[0];
  for (let i = 0; i < phases.length; i++) {
    const gap = ((phases[(i + 1) % phases.length] - phases[i] + 1) % 1) * travel;
    assert.ok(gap > ds[0].size, `gap ${gap}`);
  }
});

test("each drift lays the lanes out anew", () => {
  assert.notDeepEqual(saverDrift(6, 1280, 720, 0), saverDrift(6, 1280, 720, 1));
  assert.deepEqual(saverDrift(6, 1280, 720, 4), saverDrift(6, 1280, 720, 4));
});

test("standing still (reduced motion), each cover is where its crossing has it", () => {
  const still = saverStill(SAVER_COVERS, 1280, 720, 3);
  assert.equal(still.length, SAVER_COVERS);
  for (const s of still) assert.match(s.transform, /^translate3d\(-?[\d.]+px, -?[\d.]+px, 0\) rotate\(-?[\d.]+deg\)$/);
});

test("the clock moves on every few minutes, from side to side and never to the same spot twice running", () => {
  const a = clockSpot(0), b = clockSpot(CLOCK_STAY_MS), c = clockSpot(CLOCK_STAY_MS * 2 - 1);
  assert.deepEqual(clockSpot(CLOCK_STAY_MS - 1), a);
  assert.notEqual(a.side, b.side);
  assert.deepEqual(b, c);
  for (let i = 0; i < 12; i++) assert.notDeepEqual(clockSpot(i * CLOCK_STAY_MS), clockSpot((i + 1) * CLOCK_STAY_MS));
});
