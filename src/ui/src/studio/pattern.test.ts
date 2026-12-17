/**
 * The beat he builds, the record's tempo, and a take of his own track (pattern.ts, plan §9).
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Pattern, STEPS, TAKE_MAX_S, TAKE_MIN_S, TAKE_IDLE_S, TAKE_MIN_SOUNDS, Take, estimateBpm, quantize, stepSeconds } from "./pattern.ts";

test("a hit is put on a step, and the same sound again replaces it", () => {
  const p = new Pattern();
  p.add(3, { bank: 0, index: 1, velocity: 0.5 });
  p.add(3, { bank: 0, index: 1, velocity: 0.9 });
  p.add(3, { bank: 1, index: 1, velocity: 0.2 });
  assert.deepEqual(p.hitsAt(3).map((h) => [h.bank, h.velocity]), [[0, 0.9], [1, 0.2]]);
  assert.deepEqual(p.hitsAt(3 + STEPS), p.hitsAt(3), "steps wrap");
});

test("the grid toggles a step and reads one sound's row", () => {
  const p = new Pattern();
  assert.equal(p.toggle(0, 0, 0), true);
  assert.equal(p.toggle(4, 0, 0), true);
  assert.equal(p.toggle(0, 0, 0), false);
  assert.deepEqual(p.row(0, 0).map((x, i) => (x ? i : -1)).filter((i) => i >= 0), [4]);
  assert.equal(p.empty, false);
  p.clear();
  assert.equal(p.empty, true);
});

test("a hit lands on the nearest step, and says when that step is still to come", () => {
  const s = stepSeconds(120);   // 0.125 s
  assert.equal(s, 0.125);
  assert.deepEqual(quantize(0.26, s), { step: 2, ahead: false });
  assert.deepEqual(quantize(0.24, s), { step: 2, ahead: true });
  assert.deepEqual(quantize(1.99, s), { step: 0, ahead: true }, "just before the bar comes round");
});

/** Clicks at a tempo, with a quieter off-beat, over a hum. */
function clicks(bpm: number, seconds: number, rate = 22050): Float32Array {
  const x = new Float32Array(seconds * rate);
  for (let i = 0; i < x.length; i++) x[i] = 0.01 * Math.sin((2 * Math.PI * 80 * i) / rate);
  const beat = 60 / bpm;
  for (let t = 0.1, n = 0; t < seconds; t += beat / 2, n++) {
    const s = Math.round(t * rate), amp = n % 2 ? 0.3 : 0.8;
    for (let i = 0; i < 400 && s + i < x.length; i++) x[s + i] += amp * Math.exp(-i / 90) * (i % 2 ? 1 : -1);
  }
  return x;
}

test("the record's tempo is found, within a beat a minute", () => {
  for (const bpm of [90, 104, 120, 140]) {
    const got = estimateBpm(clicks(bpm, 8), 22050);
    assert.ok(got !== null && Math.abs(got - bpm) <= 1, `${bpm} → ${got}`);
  }
});

test("silence has no tempo", () => {
  assert.equal(estimateBpm(new Float32Array(22050 * 4), 22050), null);
});

test("a take is timed from record, and keys held at the end are let go", () => {
  const t = new Take(10);
  t.pad(10.5, 0, 3, 0.75);
  t.pad(11, 0, 4, 0.75);
  t.pad(11.5, 0, 5, 0.75);
  t.key(12, 60, 1, true);
  t.key(12.2, 62, 1, false);   // never pressed in this take: dropped
  const done = t.finish(14)!;
  assert.deepEqual(done.events, [
    { t: 0.5, k: "pad", b: 0, i: 3, v: 0.75 },
    { t: 1, k: "pad", b: 0, i: 4, v: 0.75 },
    { t: 1.5, k: "pad", b: 0, i: 5, v: 0.75 },
    { t: 2, k: "key", n: 60, v: 1, on: true },
    { t: 4, k: "key", n: 60, v: 0, on: false },
  ]);
  assert.equal(done.lengthS, 4);
});

test("a slip is not a track: too few sounds, or too short, ends with nothing kept", () => {
  const few = new Take(0);
  few.pad(0.5, 0, 1, 1);
  few.key(1, 60, 1, true);
  few.key(1.5, 60, 0, false);
  few.pad(2, 0, 2, 1);
  assert.equal(few.finish(20), null, "three sounds (a key let go is not one)");
  const quick = new Take(0);
  for (let i = 0; i < 8; i++) quick.pad(0.1 * i, 0, i, 1);
  assert.equal(quick.finish(1.2), null, "eight hits mashed in a second, stopped at once");
  const real = new Take(0);
  for (let i = 0; i < TAKE_MIN_SOUNDS; i++) real.pad(0.1 * i, 0, i, 1);
  assert.ok(real.finish(TAKE_MIN_S), "the same, given time to ring, is kept");
});

test("a take with nothing played is nothing, and a take stops at its length", () => {
  assert.equal(new Take(0).finish(5), null);
  const t = new Take(0);
  assert.equal(t.full(TAKE_MAX_S - 1), false);
  assert.equal(t.full(TAKE_MAX_S), true);
});

test("a take left alone finishes by itself: idle after his last hit, or at its length", () => {
  const t = new Take(100);
  assert.equal(t.due(100 + TAKE_IDLE_S - 1, 0), false, "counted from ● while he has not played");
  assert.equal(t.due(100 + TAKE_IDLE_S, 0), true);
  assert.equal(t.due(150, 145), false, "he played five seconds ago");
  assert.equal(t.due(150, 150 - TAKE_IDLE_S), true);
  assert.equal(t.due(100 + TAKE_MAX_S, 100 + TAKE_MAX_S), true, "full, however busy he is");
});
