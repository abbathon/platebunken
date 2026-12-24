import test from "node:test";
import assert from "node:assert/strict";
import {
  EARLY_S, HAKK_BEATS, Punches, STOP_S, backwards, colOf, cutAt, cutPhase, handAt, headAt, loopOf, mod, rms, rowOf, runDown,
  scratchOf, slipAt, slowDown, strokes, turnAt, wrap, type Deck, type Head, type SnuKind,
} from "./punch.ts";

const near = (a: number, b: number, e = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not ${b}`);
/** A record at 120: a beat is half a second, two bars are four. */
const deck: Deck = { t0: 10, len: 4, beat: 0.5 };
const even = () => 1;
const head = (h: Partial<Head>): Head => ({ deck, cut: null, turn: null, ...h });

test("four columns, and the row nearest him is the first", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 15].map(colOf), [0, 1, 2, 3, 0, 3]);
  assert.deepEqual([0, 3, 4, 8, 12, 15].map(rowOf), [0, 0, 1, 2, 3, 3]);
});

test("columns add up; in one column the newest is heard and the earlier comes back if still held", () => {
  const p = new Punches();
  p.press(0, 1, 0.5); p.press(1, 1.1, 0.5);
  assert.deepEqual([p.top(0)?.pad, p.top(1)?.pad, p.top(2)], [0, 1, null]);
  p.press(8, 2, 0.5);
  assert.equal(p.top(0)?.pad, 8);
  p.letGo(8, 4); assert.deepEqual(p.settle(4), [8]);
  assert.equal(p.top(0)?.pad, 0, "still held under it");
  assert.equal(p.top(1)?.pad, 1, "and the other column never noticed");
});

test("one let go while another is heard over it does not come back", () => {
  const p = new Punches();
  p.press(0, 1, 0.5); p.press(8, 2, 0.5); p.letGo(0, 2.1); p.letGo(8, 4); p.settle(4);
  assert.equal(p.top(0), null);
  assert.equal(p.any, false);
});

test("a tap is heard for one beat, a hold until he lets go", () => {
  const p = new Punches();
  p.press(4, 1, 0.5); p.letGo(4, 1.05);
  assert.deepEqual(p.settle(1.49), []);
  assert.equal(p.top(0)?.pad, 4);
  assert.deepEqual(p.settle(1.5), [4]);
  p.press(4, 2, 0.5);
  assert.deepEqual(p.settle(9), [], "held");
  p.letGo(4, 9); assert.deepEqual(p.settle(9), [4]);
});

test("a new press in the column ends a tap's last bit, and it does not come back after it", () => {
  const p = new Punches();
  p.press(0, 1, 0.5); p.letGo(0, 1.05); p.press(12, 1.1, 0.5); p.letGo(12, 1.2);
  assert.equal(p.top(0)?.pad, 12);
  p.settle(1.6);
  assert.equal(p.any, false);
});

test("the same pad again starts it again, and leaves one press behind, never two", () => {
  const p = new Punches();
  for (let t = 1; t < 2; t += 0.12) { p.press(0, t, 0.5); p.letGo(0, t + 0.04); }
  assert.ok(p.top(0)!.at > 1.9);
  p.settle(3); assert.equal(p.any, false);
  p.press(0, 4, 0.5); p.press(0, 4.1, 0.5); p.letGo(0, 5); p.settle(5);
  assert.equal(p.any, false, "a note-off lost and a new hit: one let-go is enough");
});

test("whatever both fists do, letting go of everything leaves nothing", () => {
  let seed = 7;
  const rand = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const p = new Punches(), down = new Set<number>();
  let t = 0;
  for (let k = 0; k < 5000; k++) {
    t += rand(120) / 1000;
    const pad = rand(16);
    if (down.has(pad)) { p.letGo(pad, t); down.delete(pad); } else { p.press(pad, t, 0.5); down.add(pad); }
    p.settle(t);
    for (const c of [0, 1, 2, 3] as const) {
      // Whatever is held in a column, something of that column is heard.
      if ([...down].some((d) => colOf(d) === c)) assert.ok(p.top(c), `column ${c} silent at ${t}`);
    }
  }
  for (const d of down) p.letGo(d, t);
  p.settle(t + 0.5);
  assert.equal(p.any, false);
  p.press(3, t, 0.5);
  assert.deepEqual(p.clear(), [3]);
  assert.equal(p.any, false);
});

test("letting go lands where the song would have been", () => {
  const at = 13.3, h = head({ turn: turnAt(deck, at, "back", even) });
  near(headAt(h, at), slipAt(deck, at));
  near(headAt(h, at + 1), 2.3);                    // a second backwards from 3.3 ...
  near(headAt(head({}), at + 1), 4.3);             // ... and the song is a second further on
  near(wrap(deck, headAt(head({}), at + 1)), 0.3); // round the loop
});

test("Hakk repeats the last whole beat, from its start, at once", () => {
  const c = cutAt(deck, 13.3, 1, even);            // 3.3 s in: the last whole beat is 2.5 to 3.0
  near(c.start, 2.5); near(c.len, 0.5);
  near(headAt(head({ cut: c }), 13.3), 2.5);
  near(headAt(head({ cut: c }), 13.4), 2.6);
});

test("the long ones fall into the record's beat by themselves; just before the beat is on it", () => {
  const c = cutAt(deck, 13.3, 1, even);
  near(c.first, 0.2);                              // the next beat is at 13.5
  near(cutPhase(c, 13.5), 0, 1e-9); near(cutPhase(c, 14), 0, 1e-6); near(cutPhase(c, 14.25), 0.25);
  const early = cutAt(deck, 13.5 - EARLY_S / 2, 1, even);
  near(early.first, 0.5);
  for (const b of HAKK_BEATS.slice(2)) { const s = cutAt(deck, 13.3, b, even); near(s.first, s.len); }
});

test("a short one takes the part of the beat that sounds, and the beat itself if they are alike", () => {
  const near3 = (from: number) => (Math.abs(from - 2.875) < 0.01 ? 1 : 0.01);
  near(cutAt(deck, 13.3, 1 / 4, near3).start, 2.875);
  near(cutAt(deck, 13.3, 1 / 4, (f) => (f > 2.6 ? 1.2 : 1)).start, 2.5);
});

test("in the record's very first beat the last whole one is the loop's end", () => {
  const c = cutAt(deck, 10.1, 1, even);
  near(c.start, -0.5); near(wrap(deck, c.start), 3.5);
});

test("the plug pulled: the record runs down in 0.8 s and stands still", () => {
  near(runDown(0), 0); near(runDown(STOP_S), STOP_S / 2); near(runDown(60), STOP_S / 2);
  const h = head({ turn: turnAt(deck, 12, "stop", even) });
  near(headAt(h, 12), 2); near(headAt(h, 20), 2.4);
});

test("an octave down is half the speed", () => {
  near(slowDown(2) - slowDown(1), 0.5);
  assert.ok(slowDown(0.05) > 0.03 && slowDown(0.05) < 0.05, "swept, not switched");
});

test("a scratch goes out and back, and ends where it began", () => {
  const ss = strokes(0.5, null), round = ss.reduce((a, s) => a + s.t, 0);
  near(round, 0.5);
  near(handAt(0, ss), 0); near(handAt(round, ss), 0, 1e-9);
  assert.ok(handAt(ss[0].t / 2, ss) > handAt(ss[0].t + ss[1].t / 2, ss), "one long, two short");
  assert.ok(ss.every((s) => s.far > 0.05));
});

test("Snu and Hakk together: the needle stays inside the bit, whatever Snu does", () => {
  for (const kind of ["back", "stop", "slow"] as SnuKind[]) for (const b of HAKK_BEATS) for (const order of [0, 1]) {
    const cut = cutAt(deck, 12 + order * 0.3, b, even), turn = turnAt(deck, 12 + (1 - order) * 0.3, kind, even);
    for (let t = 12.3; t < 16; t += 0.013) {
      const p = headAt(head({ cut, turn }), t);
      assert.ok(p >= cut.start - 1e-9 && p < cut.start + cut.len + 1e-9, `${kind} ${b} at ${t}: ${p}`);
    }
  }
});

test("a hit is heard on a record that has stopped: the bit runs down from there", () => {
  const turn = turnAt(deck, 12, "stop", even), cut = cutAt(deck, 15, 1 / 4, even);
  const h = head({ turn, cut });
  assert.notEqual(headAt(h, 15.01), headAt(h, 15.05));
});

test("a bit goes round without a seam", () => {
  const src = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 217 * i) / 48000) * 0.8);
  const step = 0.8 * 2 * Math.PI * 217 / 48000;
  for (const from of [0, 1000, 47900, -300]) {
    const l = loopOf(src, from, 3001, 200);
    assert.equal(l.length, 3001);
    near(l[0], src[mod(from, 48000)]);
    for (let i = 0; i < l.length; i++) assert.ok(Math.abs(l[(i + 1) % l.length] - l[i]) < step * 1.6, `a jump at ${i} from ${from}`);
  }
});

test("a scratch is silent where the hand turns, and has sound between", () => {
  const src = Float32Array.from({ length: 96000 }, (_, i) => Math.sin((2 * Math.PI * 300 * i) / 48000) * 0.8);
  const s = scratchOf(src, 48000, 0.5, strokes(0.5, null));
  assert.equal(s.length, 24000);
  assert.ok(Math.abs(s[0]) < 0.01 && Math.abs(s[s.length - 1]) < 0.01 && Math.abs(s[6000]) < 0.02);
  assert.ok(rms(s) > 0.3);
});

test("backwards is backwards", () => {
  assert.deepEqual([...backwards(Float32Array.from([1, 2, 3]))], [3, 2, 1]);
});
