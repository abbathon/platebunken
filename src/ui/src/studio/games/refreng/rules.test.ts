import { test } from "node:test";
import assert from "node:assert/strict";
import { Ear, STEPS, Show, isOver, nextOf } from "./rules.ts";

const DT = 0.03;
const calls = [{ t: 20, end: 24, at: [20, 22] }, { t: 40, end: 43, at: [40] }, { t: 44, end: 47, at: [44] }, { t: 60, end: 62, at: [60] }];
/** A made-up record: how loud it is in the feed at `t`, with a beat and a louder refrain. */
const rec = (t: number, call: boolean) => (call ? 0.5 : 0.3) * (0.55 + 0.45 * Math.abs(Math.sin(t * 6.1)));
/** Sings a song through the ear. `leak`: the record in the microphone; `colour`: what the room does to it; `voice`: his own. */
function sing(o: { leak: number; colour?: (t: number, call: boolean) => number; voice?: (t: number, m: string) => number; feed?: boolean; ear?: Ear }) {
  const show = new Show(calls), ear = o.ear ?? new Ear();
  for (let t = 0; t < 66; t += DT) {
    const m = show.at(t), call = m.phase === "call", r = rec(t, call), v = o.voice?.(t, m.phase) ?? 0;
    const rms = Math.hypot(r * o.leak * (o.colour?.(t, call) ?? 1), v);
    // The record has a tone too: it has a singer.
    if (ear.hear(rms, 220, o.feed === false ? null : r, call, DT)) show.shout(t, DT);
  }
  return show;
}

test("the record alone lights nothing: quiet, loud, or in other colours in the refrain", () => {
  for (const leak of [0.05, 0.3, 1]) for (const feed of [true, false]) assert.equal(sing({ leak, feed }).count, 0, `leak ${leak}, feed ${feed}`);
  for (const colour of [(t: number) => 0.6 + 0.4 * Math.sin(t * 0.9), (_: number, c: boolean) => (c ? 1.8 : 1), (t: number) => (Math.floor(t / 7) % 2 ? 0.5 : 1)]) {
    assert.equal(sing({ leak: 0.4, colour }).count, 0);
  }
});

test("his shout over the record lights every refrain, with a feed and without", () => {
  for (const feed of [true, false]) assert.equal(sing({ leak: 0.2, feed, voice: (_, m) => (m === "call" ? 0.45 : 0) }).count, 4, `feed ${feed}`);
});

test("he may sing the verses too: the bar rises, but not out of reach", () => {
  const s = sing({ leak: 0.2, voice: (t, m) => (m === "call" ? 0.5 : Math.sin(t) > 0.3 ? 0.25 : 0) });
  assert.ok(s.count >= 3, String(s.count));
});

test("a bang without a tone is no shout, and nothing is one before the record is known", () => {
  const ear = new Ear();
  assert.equal(ear.hear(0.9, 300, 0.3, true, DT), false);
  for (let t = 0; t < 5; t += DT) ear.hear(0.03, 200, 0.3, false, DT);
  for (let t = 0; t < 1; t += DT) ear.hear(0.03, null, 0.3, true, DT);
  assert.equal(ear.hear(0.9, null, 0.3, true, DT), false);
  assert.equal(ear.hear(0.9, 300, 0.3, true, DT), true);
  ear.forget();
  assert.equal(ear.hear(0.9, 300, 0.3, true, DT), false);
});

test("a long shout does not become the room", () => {
  const ear = new Ear();
  for (let t = 0; t < 6; t += DT) ear.hear(0.05, 200, 0.3, false, DT);
  let heard = 0;
  for (let t = 0; t < 20; t += DT) heard += ear.hear(0.5, 300, 0.4, true, DT) ? DT : 0;
  assert.ok(heard > 19.5);
});

test("3, 2, 1, and no count between two refrains in one breath", () => {
  const s = new Show(calls);
  assert.deepEqual([10, 17.5, 18.5, 19.5].map((e) => s.at(e).count), [0, 3, 2, 1]);
  assert.equal(s.at(19.8).phase, "call", "he may be a little early");
  assert.equal(s.at(24.3).phase, "call", "and a little late");
  assert.equal(s.at(30).phase, "verse");
  assert.equal(s.at(43.4).phase, "call");
  assert.equal(s.at(43.72).i, 2, "straight into the next one");
  assert.equal(s.at(63).phase, "over");
  assert.equal(new Show([]).at(3).phase, "over");
});

test("the show only ever grows, and all of it can be seen however few the refrains", () => {
  for (const n of [1, 3, 7, 20]) {
    const s = new Show(Array.from({ length: n }, (_, i) => ({ t: 10 + i * 10, end: 13 + i * 10, at: [10 + i * 10] })));
    let was = 0;
    for (let i = 0; i < n; i++) { s.shout(11 + i * 10, 5); assert.ok(s.step >= was && s.step > 0); was = s.step; }
    assert.equal(was, STEPS);
  }
  const s = new Show(calls);
  assert.equal(s.shout(21, 5), 0);
  assert.equal(s.shout(21.5, 5), -1, "lit once");
  assert.equal(s.shout(30, 5), -1, "a shout in the verse lights nothing, and costs nothing");
  assert.equal(s.count, 1);
});

test("three hits on a pad do what a shout does", () => {
  const s = new Show(calls);
  assert.deepEqual([20.1, 20.4, 20.7].map((e) => s.hit(e)), [-1, -1, 0]);
  assert.equal(s.hit(30), -1);
});

test("the end, and the next song", () => {
  assert.equal(isOver(199, 200), false); assert.equal(isOver(199.4, 200), true); assert.equal(isOver(5, 0), false);
  assert.deepEqual([nextOf(0, 4), nextOf(3, 4), nextOf(0, 1), nextOf(0, 0)], [1, 0, 0, -1]);
});
