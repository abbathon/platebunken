/** "Sangstjerner" (rules.ts). The tune is invented. node --test src/ui/src/studio/games/sang/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LATE_S, Late, NEAR_HIS, STARS, Take, nextOf, noteAt, placeAt, ros, sagt, starFill, sungAt, type Line, pagesOf, stepOn, surprise } from "./rules.ts";

const MIDI = [60, 64, 67, 65, 62, 69];
const line = (t: number, d = 0.4, tone = true): Line => ({ t, text: "la la la", notes: MIDI.map((midi, k) => ({ t: t + k * 0.5, d, midi, text: "la ", gold: k === 5, tone })) });
const song = [line(12), line(15.2), line(30)];
const DT = 0.03;
/** Somebody sings it: `midi` says what, `late` how late. */
function sing(take: Take, midi: (m: number, t: number) => number | null, o: { late?: Late; by?: number } = {}): void {
  const by = o.by ?? 0;
  for (let e = 0; e < 36; e += DT) {
    const at = e - by, n = take.lines.flatMap((l) => l.notes).find((x) => at >= x.t && at < x.t + x.d), m = n ? midi(n.midi, at) : null;
    o.late?.hear(e, m);
    take.hear(e - (o.late?.value ?? by), DT, m, m !== null);
    if (o.late && Math.floor(e / 3) !== Math.floor((e + DT) / 3)) o.late.learn(take.lines);
  }
}

test("one line at a time, counted in after a rest, and a long rest can be jumped over", () => {
  assert.deepEqual(placeAt(song, 0), { i: 0, wait: 12, count: 0, long: true });
  assert.equal(placeAt(song, 9.5).count, 3);
  assert.equal(placeAt(song, 13).i, 0);
  assert.equal(placeAt(song, 15.17).i, 1, "the next line is there before its first tone");
  assert.equal(placeAt(song, 15.17).count, 0, "no counting between two lines in one breath");
  assert.deepEqual([placeAt(song, 19).i, placeAt(song, 19).long, placeAt(song, 25).long], [2, true, false]);
  assert.equal(placeAt(song, 34).i, -1);
  assert.deepEqual([11, 12.1, 12.45, 12.6].map((e) => noteAt(song[0], e)), [-1, 0, 0, 1]);
});

test("sung right it is five stars, in any octave and near enough", () => {
  for (const by of [0, 12, -24, 1.5, NEAR_HIS - 0.1]) {
    const k = new Take(song, NEAR_HIS); sing(k, (m) => m + by);
    assert.deepEqual([k.stars, k.line(0), k.lit(2, 5)], [5, 1, true], `${by}`);
    assert.ok(k.stripes[0].every((s) => s.on));
  }
});

test("a fast song with tones too short to find one by one can be sung all the same", () => {
  const fast = [0, 4, 8].map((t): Line => ({ t: t + 5, text: "", notes: Array.from({ length: 16 }, (_, k) => ({ t: t + 5 + k * 0.2, d: 0.17, midi: 60 + [0, 2, 4, 2][k % 4], text: "la", gold: false, tone: true })) }));
  const k = new Take(fast, 2.2); sing(k, (m) => m + 0.5);
  assert.equal(k.stars, 5);
});

test("half of it is worth stars too, silence none, and beside the tones little", () => {
  const half = new Take(song, NEAR_HIS); sing(half, (m, t) => (t % 1 < 0.5 ? m : null));
  assert.ok(half.stars >= 3, `${half.score}`);
  const none = new Take(song, NEAR_HIS); sing(none, () => null);
  assert.deepEqual([none.score, none.stars], [0, 0]);
  const off = new Take(song, 1.25); sing(off, (m) => m + 5);
  assert.ok(off.score < 0.3, `${off.score}`);
  assert.ok(off.stripes[0].some((s) => !s.on && Math.round(s.off) === 5), "and it is drawn where it was");
});

test("a spoken word asks for a voice, not for a tone", () => {
  const rap = [line(5, 0.4, false)], k = new Take(rap, 1.25);
  for (let e = 4; e < 9; e += DT) k.hear(e, DT, null, true);
  assert.equal(k.line(0), 1);
});

test("it learns how late the voice comes, early or late, and not from one who sings something else", () => {
  const long = Array.from({ length: 8 }, (_, i) => line(2 + i * 4));
  for (const by of [-0.15, 0.1, 0.45]) {
    const late = new Late(); sing(new Take(long, 2.2), (m) => m, { late, by });
    assert.ok(Math.abs(late.value - by) < 0.08, `${by}: ${late.value}`);
  }
  const late = new Late(); sing(new Take(long, 2.2), (m) => m + 6, { late, by: 0.5 });
  assert.ok(Math.abs(late.value - LATE_S) < 0.02);
  assert.equal(new Late(Number.NaN).value, LATE_S);
});

test("the stars fill one after the other, and the words say what the next one takes", () => {
  assert.deepEqual([starFill(0.35, 1), starFill(0.35, 2) > 0.4 && starFill(0.35, 2) < 0.6, starFill(0.35, 3)], [1, true, 0]);
  assert.deepEqual(sagt(0.4), { head: "To stjerner!", more: "Du sang 40 av 100. 5 til gir den tredje stjernen." });
  assert.equal(sagt(0).head, "Takk for sangen!"); assert.equal(sagt(1).head, "Fem stjerner!"); assert.equal(sagt(STARS[0]).head, "Én stjerne!");
  assert.equal(ros(0.3, 0), null); assert.ok(ros(1, 1));
  assert.deepEqual([nextOf(1, 3), nextOf(2, 3), nextOf(0, 0)], [1 + 1, 0, -1]);
});

test("the arrows go over the covers and turn the page at its edge", () => {
  // 27 songs: two whole pages and three on the last.
  const go = (at: number, dir: "left" | "right" | "up" | "down", n = 27) => stepOn(at, n, dir);
  assert.deepEqual([go(0, "right"), go(5, "right"), go(11, "right"), go(23, "right"), go(26, "right")], [1, 12, 18, 26, null]);
  assert.deepEqual([go(1, "left"), go(0, "left"), go(12, "left"), go(18, "left")], [0, null, 5, 11]);
  assert.deepEqual([go(2, "down"), go(8, "down"), go(17, "down"), go(23, "down"), go(24, "down")], [8, 14, 23, 26, null]);
  assert.deepEqual([go(8, "up"), go(14, "up"), go(5, "down", 8)], [2, "tabs", 7]);
  for (let n = 1; n < 40; n++) for (let at = 0; at < n; at++) for (const d of ["left", "right", "up", "down"] as const) { const to = go(at, d, n); assert.ok(to === null || to === "tabs" || (to >= 0 && to < n && to !== at), `${at} of ${n} ${d}: ${to}`); }
  // By the right arrow alone he comes to the last page.
  let at = 0; for (let to = go(at, "right"); typeof to === "number"; to = go(at, "right")) at = to;
  assert.equal(at, 26);
  assert.deepEqual([pagesOf(0), pagesOf(12), pagesOf(13)], [1, 1, 2]);
});

test("a surprise is another song, and rather one nobody has sung", () => {
  for (let k = 0; k < 10; k++) assert.equal(surprise([3, 4, 5], 3, (i) => i === 4, () => k / 10), 5);
  assert.equal(surprise([3, 4], 3, () => true, () => 0), 4);
  assert.deepEqual([surprise([3], 3, () => true), surprise([], 0, () => false)], [3, -1]);
});

test("the room is heard only where nobody is meant to sing", () => {
  assert.deepEqual([5, 11.9, 12.2, 14.45, 15.2, 18.3, 19].map((t) => sungAt(song, t)), [false, true, true, true, true, true, false]);
});
