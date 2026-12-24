/** The last thing said (phrase.ts): node --test src/ui/src/studio/games/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LONGEST_S, PhraseTape, babble, backwards, fromFirstSound, level } from "./phrase.ts";

const RATE = 8000, PIECE = 400;   // 50 ms
/** Feed seconds of a level; returns how many sentences came. */
function feed(t: PhraseTape, s: number, amp: number, voice: boolean): number {
  let n = 0;
  for (let k = 0; k < Math.round((s * RATE) / PIECE); k++) if (t.push(new Float32Array(PIECE).fill(amp), voice)) n++;
  return n;
}
const secs = (t: PhraseTape) => t.last!.length / RATE;

test("a sentence: from a moment before it, until a short quiet", () => {
  const t = new PhraseTape(RATE);
  feed(t, 2, 0.01, false);
  assert.equal(t.last, null);
  feed(t, 1.5, 0.3, true);
  assert.equal(feed(t, 1, 0.01, false), 1);
  // The silence kept from before it is gone but for a breath, so the answer comes at once.
  assert.ok(secs(t) > 1.5 && secs(t) < 1.8, String(secs(t)));
});

test("a breath between two words does not end it; a new sentence replaces the last", () => {
  const t = new PhraseTape(RATE);
  feed(t, 0.5, 0.3, true); feed(t, 0.4, 0.01, false); feed(t, 0.5, 0.3, true);
  assert.equal(feed(t, 1, 0, false), 1);
  const first = secs(t);
  assert.ok(first > 1.3);
  feed(t, 0.5, 0.3, true); feed(t, 1, 0, false);
  assert.ok(secs(t) < first);
});

test("a click is not a word, and one that never ends is cut", () => {
  const t = new PhraseTape(RATE);
  feed(t, 0.1, 0.5, true); assert.equal(feed(t, 1, 0, false), 0);
  assert.equal(t.last, null);
  assert.equal(feed(t, LONGEST_S + 1, 0.3, true), 1);
  assert.ok(secs(t) <= LONGEST_S + 0.1);
});

test("while a creature speaks nothing is taken in, and the last sentence stays", () => {
  const t = new PhraseTape(RATE);
  feed(t, 0.6, 0.3, true); feed(t, 1, 0, false);
  const had = t.last;
  feed(t, 0.5, 0.3, true); t.drop();
  assert.equal(feed(t, 1, 0, false), 0);
  assert.equal(t.last, had);
});

test("a whisper is lifted, a shout is brought down, and the ends are soft", () => {
  const top = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(top(level(new Float32Array(RATE).fill(0.2), RATE)) - 0.7) < 0.01);
  assert.ok(Math.abs(top(level(new Float32Array(RATE).fill(1), RATE)) - 0.7) < 0.01);
  assert.ok(top(level(new Float32Array(RATE).fill(0.02), RATE)) < 0.11, "not lifted for ever");
  assert.ok(Math.abs(level(new Float32Array(RATE).fill(0.5), RATE)[0]) < 0.02);
});

test("backwards is a copy, and the babble is a short sound", () => {
  const x = Float32Array.from([1, 2, 3]);
  assert.deepEqual([...backwards(x)], [3, 2, 1]);
  assert.deepEqual([...x], [1, 2, 3]);
  const b = babble(RATE);
  assert.ok(b.length / RATE < 0.8 && b.some((v) => Math.abs(v) > 0.5));
  assert.ok(b.every(Number.isFinite));
});

test("the first sound is found, a soft consonant too, with a little in front of it", () => {
  const x = new Float32Array(RATE);
  x.fill(0.002, 0, 3000); x.fill(0.05, 3000, 3400); x.fill(0.6, 3400, 7000);
  const cut = x.length - fromFirstSound(x, RATE).length;
  assert.ok(cut > 2700 && cut <= 3000, String(cut));
  assert.equal(fromFirstSound(new Float32Array(100), RATE).length, 100, "silence is left alone");
});
