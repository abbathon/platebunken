import { test } from "node:test";
import assert from "node:assert/strict";
import { Board, GOLD_MAX, LAMPS_MAX, RUN, lampAt, lampsFor, told, whoSings, type Heard } from "./syngeLys.ts";

const she = (hz: number | null = 300, rms = 0.2): Heard => ({ sings: true, rms, hz }), quiet: Heard = { sings: false, rms: 0.01, hz: null };
const line = (t: number, text = `linje nummer ${t}`) => ({ t, text });
const sing = (b: Board, from: number, to: number, mics: Heard[]) => { const lit: number[] = []; for (let e = from; e < to; e += 0.03) { const i = b.hear(e, 0.03, mics); if (i >= 0) lit.push(i); } return lit; };

test("a lamp for each line, none for a pause or a text without timing, and no moment belongs to two", () => {
  const l = lampsFor([line(10), line(14), { t: 18, text: "" }, line(30)]);
  assert.equal(l.length, 3);
  for (let i = 1; i < l.length; i++) assert.ok(l[i].parts[0].from >= l[i - 1].parts.at(-1)!.to);
  assert.ok(l[1].parts[0].to <= 18, "the empty line ends it");
  assert.deepEqual(lampsFor([{ t: null, text: "uten tid" }]), []);
  assert.deepEqual(lampsFor([]), []);
});

test("lines in one breath are one lamp, and a song with very many lines shares them", () => {
  assert.equal(lampsFor([line(10), line(10.5), line(14)]).length, 2);
  const many = lampsFor(Array.from({ length: 130 }, (_, i) => line(i * 2)));
  assert.ok(many.length <= LAMPS_MAX && many.length > LAMPS_MAX / 2);
  assert.equal(many.reduce((n, l) => n + l.parts.length, 0), 130, "no line is lost");
});

test("every lamp can be lit inside its own time", () => {
  for (const gap of [1, 1.3, 2, 5, 40]) for (const l of lampsFor([line(5), line(5 + gap), line(5 + 2 * gap)])) {
    const long = l.parts.reduce((s, p) => s + p.to - p.from, 0);
    assert.ok(l.need > 0 && l.need < long, `${gap} s between lines: ${l.need} of ${long}`);
  }
});

test("gold is the line that comes back, at most five of them, spread over the song", () => {
  const refr = (t: number) => line(t, "Dette er refrenget, hei!");
  const l = lampsFor([line(0), refr(5), line(10), refr(15), line(20), refr(25)]);
  assert.deepEqual(l.map((x) => x.gold), [false, true, false, true, false, true]);
  const lots = lampsFor(Array.from({ length: 24 }, (_, i) => (i % 2 ? refr(i * 5) : line(i * 5))));
  const at = lots.flatMap((x, i) => (x.gold ? [i] : []));
  assert.equal(at.length, GOLD_MAX);
  assert.equal(at[0], 1); assert.equal(at.at(-1), 23);
  assert.ok(lampsFor([line(0), line(5), line(10)]).every((x) => !x.gold), "a song that repeats nothing has none");
  assert.ok(lampsFor([line(0, "Oh oh"), line(5, "Oh oh"), line(9, "Oh oh")]).every((x) => !x.gold), "a cry is not a line");
});

test("singing the line lights its lamp, once, and it never goes out", () => {
  const b = new Board([line(10), line(14), line(18)]);
  assert.deepEqual(sing(b, 5, 9.5, [she()]), [], "before the song begins nothing is lit");
  assert.equal(b.count, 0);
  assert.deepEqual(sing(b, 10, 13, [she()]), [0]);
  assert.deepEqual(sing(b, 14, 30, [quiet]), []);
  assert.equal(b.fill(0), 1); assert.equal(b.fill(1), 0); assert.equal(b.count, 1);
  sing(b, 10, 13, [quiet]);
  assert.ok(b.lit(0), "the song from an earlier place takes nothing away");
});

test("noise without a tone lights nothing: a drum in the microphone is no voice", () => {
  const b = new Board([line(10), line(14)]);
  sing(b, 9, 30, [she(null)]);
  assert.equal(b.count, 0);
});

test("a consonant without a tone does not stop the count", () => {
  const b = new Board([line(10)]);
  for (let e = 10, k = 0; e < 14; e += 0.03, k++) b.hear(e, 0.03, [she(k % 10 < 5 ? 300 : null)]);
  assert.ok(b.lit(0));
});

test("two microphones: the louder one is meant, as loud as each other both are", () => {
  assert.deepEqual(whoSings([she(300, 0.3), she(300, 0.1)]), [true, false]);
  assert.deepEqual(whoSings([she(300, 0.3), she(300, 0.2)]), [true, true]);
  assert.deepEqual(whoSings([quiet, she(300, 0.1)]), [false, true]);
  const b = new Board([line(10), line(15), line(20)]);
  sing(b, 10, 14, [she(300, 0.3), she(300, 0.05)]); sing(b, 15, 19, [quiet, she()]); sing(b, 20, 24, [she(), she()]);
  assert.deepEqual([b.whose(0), b.whose(1), b.whose(2)], ["a", "b", "ab"]);
});

test("the wire is lit by four in a row, and a gap takes nothing away", () => {
  const b = new Board(Array.from({ length: 9 }, (_, i) => line(i * 5)));
  const on = (i: number) => { b.sung[i][0] = 9; };
  for (let i = 0; i < RUN - 1; i++) on(i);
  assert.ok(!b.wire(0));
  on(RUN - 1);
  assert.deepEqual([0, 1, 2, 3].map((i) => b.wire(i)), [true, true, true, false]);
  on(6);
  assert.ok(b.wire(0) && !b.wire(6));
});

test("where the song is: the line being sung, the one to come, and none after the last", () => {
  const l = lampsFor([line(10), { t: 14, text: "" }, line(30)]);
  assert.deepEqual(lampAt(l, 2), { i: 0, on: false });
  assert.deepEqual(lampAt(l, 11), { i: 0, on: true });
  assert.deepEqual(lampAt(l, 20), { i: 1, on: false });
  assert.deepEqual(lampAt(l, 99), { i: -1, on: false });
});

test("the longest tone: held, through a breath, and cut by a new one", () => {
  const b = new Board([line(0)]);
  sing(b, 0, 2, [she(300)]); sing(b, 2, 2.1, [quiet]); sing(b, 2.1, 4, [she(305)]);
  assert.ok(Math.abs(b.longest - 4) < 0.2, String(b.longest));
  sing(b, 4, 6, [she(500)]);
  assert.ok(b.longest < 4.2, "another tone is another tone");
});

test("the last picture says what she did, and nothing when no lamp is lit", () => {
  const b = (count: number, gold = 0, longest = 0) => ({ count, gold, longest, lamps: { length: 20 } });
  assert.equal(told(b(0), 1), null);
  assert.deepEqual(told(b(1), 1), { head: "Du tente én lampe!", more: [] });
  assert.deepEqual(told(b(12, 3, 4.2), 1), { head: "Du tente 12 lamper!", more: ["3 av dem er gullstjerner.", "Den lengste tonen varte i 4 sekunder."] });
  assert.equal(told(b(20, 1), 2)!.head, "Dere tente alle lampene!");
});
