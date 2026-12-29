import { test } from "node:test";
import assert from "node:assert/strict";
import { LAG_S, LETT, LINE_LIT, Lag, Take, VANLIG, offBy, ros, sagt, toneAt, tuneOf } from "./tonerLogic.ts";
import { SANGER } from "./tonerSanger.ts";

const DT = 0.03;
/** Somebody who sings the tune `off` semitones beside it, from `from` to `to`, heard `late` seconds after. */
const sing = (k: Take, from: number, to: number, off = 0, who = 0) => { const lit: number[] = []; for (let t = from; t < to; t += DT) { const i = toneAt(k.tune.tones, t), n = k.tune.tones[i]; const v = n && t >= n.t ? n.midi + off : null, r = k.hear(t, DT, who ? [null, v] : [v]); if (r >= 0) lit.push(r); } return lit; };

test("twelve tunes, each laid out in time with no hole and no overlap, for half a minute or so", () => {
  assert.equal(SANGER.length, 12);
  assert.equal(new Set(SANGER.map((s) => s.song.id)).size, 12);
  for (const s of SANGER) {
    const u = tuneOf(s), id = s.song.id;
    assert.ok(u.start >= 2.4, `${id}: time to find the first tone, ${u.start}`);
    assert.ok(u.end > 22 && u.end < 75, `${id}: ${u.end} s`);
    for (let i = 1; i < u.tones.length; i++) assert.ok(u.tones[i].t >= u.tones[i - 1].t + u.tones[i - 1].d - 1e-6, id);
    for (let i = 1; i < u.beats.length; i++) assert.ok(Math.abs(u.beats[i].t - u.beats[i - 1].t - u.beatS) < 1e-6, `${id}: the band's clock never skips`);
    assert.ok(u.low >= 53 && u.high <= 80, `${id}: ${u.low} to ${u.high}`);
    assert.ok(u.tones.some((t) => t.gold) && !u.tones[0].gold, id);
    assert.ok(u.tones.filter((t) => t.counts).length >= u.tones.length * 0.45, `${id}: enough of it can be hit`);
    for (const l of u.lines) assert.ok(u.tones.slice(l.from, l.to).some((t) => t.counts), `${id}: a line with nothing to hit`);
  }
});

test("every octave is right: a deep voice and a high one sing the same tone", () => {
  assert.equal(offBy(60, 60), 0); assert.equal(offBy(48, 60), 0); assert.equal(offBy(84, 60), 0);
  assert.equal(offBy(59, 60), -1); assert.equal(offBy(73, 60), 1);
  assert.ok(Math.abs(offBy(66, 60)) === 6);
});

test("sung right, everything is lit and in one row; sung beside it, nothing", () => {
  for (const s of SANGER) {
    const u = tuneOf(s), k = new Take(u);
    sing(k, 0, u.end, 12);
    assert.equal(k.count, k.total, s.song.id); assert.equal(k.best, k.total);
    assert.ok(u.lines.every((_, i) => k.line(i) === 1));
    const w = new Take(u);
    sing(w, 0, u.end, 4);
    assert.equal(w.count, 0, `${s.song.id}: four semitones beside is not on it`);
  }
});

test("the kind way takes two semitones, the other one", () => {
  const u = tuneOf(SANGER[3]);
  const at = (off: number, tol: number) => { const k = new Take(u, tol); sing(k, 0, u.end, off); return k.count / k.total; };
  assert.equal(at(2, LETT), 1); assert.equal(at(2, VANLIG), 0); assert.equal(at(1.1, VANLIG), 1); assert.equal(at(-2, LETT), 1);
});

test("one drone for the whole tune does not win it", () => {
  for (const s of SANGER) {
    const u = tuneOf(s), k = new Take(u, VANLIG);
    for (let t = 0; t < u.end; t += DT) k.hear(t, DT, [60]);
    assert.ok(k.count < k.total * 0.55, `${s.song.id}: ${k.count} of ${k.total}`);
  }
});

test("part of a tone is enough, a moment without pitch is no gap, and what is hit stays", () => {
  const u = tuneOf(SANGER[4]), n = u.tones[0], k = new Take(u);
  for (let t = n.t, i = 0; t < n.t + n.d * 0.6; t += DT, i++) k.hear(t, DT, [i % 4 === 3 ? null : n.midi]);
  assert.ok(k.lit(0)); assert.equal(k.stripes[0].length, 1, "one stripe, not four");
  assert.ok(k.stripes[0][0].from >= n.t);
  sing(k, n.t, n.t + n.d, 5);
  assert.ok(k.lit(0));
});

test("a row is broken by a tone that was missed, not by one too short to count", () => {
  const u = tuneOf(SANGER.find((s) => s.song.id === "enebar")!), k = new Take(u);
  for (let t = 0; t < u.lines[1].t1; t += DT) { const i = toneAt(u.tones, t), n = u.tones[i]; k.hear(t, DT, [n && n.counts && t >= n.t ? n.midi : null]); }
  assert.equal(k.best, u.tones.slice(0, u.lines[1].to).filter((n) => n.counts).length);
  const m = new Take(u);
  sing(m, 0, u.lines[0].t1); sing(m, u.lines[0].t1, u.lines[1].t1, 5); sing(m, u.lines[2].t0, u.lines[2].t1);
  assert.equal(m.best, u.tones.slice(0, u.lines[0].to).filter((n) => n.counts).length);
});

test("two voices light the same tones, each with its own stripe", () => {
  const u = tuneOf(SANGER[3]), k = new Take(u), n = u.tones[0];
  for (let t = n.t; t < n.t + n.d; t += DT) k.hear(t, DT, [n.midi, n.midi + 12]);
  assert.deepEqual(k.stripes[0].map((s) => s.who), [0, 1]);
  sing(k, u.tones[1].t, u.tones[1].t + u.tones[1].d, 0, 1);
  assert.ok(k.lit(1)); assert.equal(k.count, 2);
});

test("how late she is heard is learnt from the singing, from either side, and not from silence or nonsense", () => {
  for (const [begin, real] of [[LAG_S, 0.26], [0.3, 0.06], [LAG_S, 0.12]]) {
    const u = tuneOf(SANGER[3]), g = new Lag(begin);
    for (const l of u.lines) {
      for (let e = l.t0; e < l.t1 + 0.3; e += DT) { const i = toneAt(u.tones, e - real), n = u.tones[i]; g.hear(e, n && e - real >= n.t ? n.midi + 0.4 : null); }
      g.learn(u.tones);
    }
    assert.ok(Math.abs(g.value - real) < 0.05, `from ${begin} to ${real}: ${g.value}`);
  }
  const u = tuneOf(SANGER[0]), g = new Lag();
  assert.equal(g.learn(u.tones), LAG_S);
  for (let e = 0, x = 7; e < 20; e += DT) { x = (x * 16807) % 2147483647; g.hear(e, 55 + (x % 240) / 10); }
  assert.equal(g.learn(u.tones), LAG_S, "a voice that sings something else moves nothing");
});

test("the words are about what she did, and never about what she did not", () => {
  assert.equal(sagt({ count: 0, total: 30, best: 0 }, 1).head, "Takk for sangen!");
  assert.equal(sagt({ count: 1, total: 30, best: 1 }, 1).head, "Du traff én tone!");
  assert.deepEqual(sagt({ count: 24, total: 30, best: 9 }, 1), { head: "Du traff 24 toner!", more: "Lengste rekke: 9 toner på rad." });
  assert.equal(sagt({ count: 30, total: 30, best: 30 }, 2).head, "Dere traff alle tonene!");
  assert.equal(ros(0.3, 0), null); assert.ok(ros(0.8, 1)); assert.ok(ros(1, 2));
  assert.ok(LINE_LIT <= 0.5);
});
