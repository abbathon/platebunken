/**
 * The studio games' rules (rules.ts).
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ECHO_CALLS, SIMON_MAX, SONGS, callSteps, echoes, followStep, nextLight, nextSimonLength, simonProgress, simonSequence,
  sizeOf, voiceBursts, voiceThreshold,
} from "./rules.ts";

const beat = 0.5; // 120 bpm
const at = (beats: readonly number[], jitter: number[] = []) => beats.map((b, i) => b * beat + (jitter[i] ?? 0));

test("an echo with the same rhythm, a little loose, counts", () => {
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 0.5, 1], [0, 0.04, -0.03])), true);
  assert.equal(echoes(at([0, 1]), at([0, 1], [0, 0.1])), true, "two hits: any two hits are the echo");
});

test("an echo in a different rhythm, or far off in count, does not", () => {
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 1, 1.25])), false);
  assert.equal(echoes(at([0, 1]), at([0, 0.5, 1, 1.5])), false);
  assert.equal(echoes(at([0, 1]), []), false);
});

test("from three hits up, one more or one fewer is still an echo", () => {
  assert.equal(echoes(at([0, 0.5, 1, 2]), at([0, 0.5, 1])), true);
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 0.5, 1, 1.5])), true);
});

test("every call is two to four hits within two and a half beats", () => {
  for (const c of ECHO_CALLS) {
    assert.ok(c.length >= 2 && c.length <= 4);
    assert.ok(c[c.length - 1] <= 2.5);
  }
});

test("a call becomes loop steps, four to a beat", () => {
  assert.deepEqual(callSteps([0, 0.5, 1]), [0, 2, 4]);
  assert.deepEqual(callSteps([0, 1], 3.5), [14, 2], "wraps round the bar");
});

test("Simon grows on success, shrinks quietly otherwise, never past four or below two", () => {
  assert.equal(nextSimonLength(2, true), 3);
  assert.equal(nextSimonLength(SIMON_MAX, true), SIMON_MAX);
  assert.equal(nextSimonLength(3, false), 2);
  assert.equal(nextSimonLength(2, false), 2);
});

test("a Simon sequence never repeats a pad back to back", () => {
  let i = 0;
  const rand = () => [0.1, 0.1, 0.1, 0.5, 0.5, 0.9][i++ % 6];
  const s = simonSequence(4, rand);
  assert.equal(s.length, 4);
  for (let k = 1; k < s.length; k++) assert.notEqual(s[k], s[k - 1]);
});

test("Simon follows his answer as it comes", () => {
  assert.equal(simonProgress([3, 7, 1], [3]), "going");
  assert.equal(simonProgress([3, 7, 1], [3, 7, 1]), "done");
  assert.equal(simonProgress([3, 7, 1], [3, 2]), "off");
});

test("the light never stays on the same pad", () => {
  for (let prev = 0; prev < 16; prev++) for (const r of [0, 0.3, 0.99]) {
    const n = nextLight(prev, () => r);
    assert.ok(n !== prev && n >= 0 && n < 16);
  }
});

test("giant, mouse, and the middle that is neither", () => {
  assert.equal(sizeOf(1), "giant");
  assert.equal(sizeOf(0.2), "mouse");
  assert.equal(sizeOf(0.5), "between");
});

test("singing is found as bursts; a breath joins, a blip is dropped", () => {
  const f = 0.02;
  const lv = [0, 0, ...Array(15).fill(0.3), 0, 0, 0, ...Array(15).fill(0.3), 0, 0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const b = voiceBursts(lv, f, 0.1, 0.05);
  assert.equal(b.length, 2, "two syllables, and the blip is gone");
  assert.ok(Math.abs(b[0].start - 0.04) < 1e-9);
  assert.ok(Math.abs(b[0].end - b[0].start - 0.3) < 1e-9);
});

test("the voice threshold follows the room but never sinks to nothing", () => {
  assert.equal(voiceThreshold(0), 0.02);
  assert.equal(voiceThreshold(0.05), 0.15000000000000002);
});

test("following a song: the right key moves on, a wrong key is just a note", () => {
  const s = SONGS.lam;
  assert.equal(followStep(s, 0, 60), 1);
  assert.equal(followStep(s, 1, 61), 1);
  assert.equal(followStep(s, s.length, 60), s.length);
  for (const song of Object.values(SONGS)) for (const n of song) assert.ok(n >= 53 && n <= 89, "inside the PSS-A50's keys");
});
