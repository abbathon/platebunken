// Syng med's rules: the ten voices and their order, the old ones, the ribbon's height, the shelf's songs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EFFECTS, RETIRED, detectPitch, fxForPad, hzToMidi, isEffect, mostUsed, pitchHeight, type EffectId } from "./voicefx.ts";
import { keyPad } from "./record.ts";

test("ten voices, each once, in the order both kiosks have: 1-9 and 0", () => {
  assert.deepEqual([...EFFECTS], ["mus", "kjempe", "robot", "romvesen", "spokelse", "kor", "vann", "ekko", "hule", "synger"]);
  assert.equal(new Set([...EFFECTS, ...RETIRED]).size, 13);
});

test("a song made with a voice that has no pad any more still says which it was; anything else is no voice", () => {
  for (const id of ["hall", "telefon", "wah", "mus", "synger", "plain"]) assert.equal(isEffect(id), true, id);
  for (const x of ["", "constructor", "Mus", null, undefined, 3]) assert.equal(isEffect(x), false);
  assert.ok(RETIRED.every((id) => !EFFECTS.includes(id)));
});

test("pads 1–10 pick the ten pictures in order, from his own voice", () => {
  EFFECTS.forEach((id, i) => assert.equal(fxForPad(i, EFFECTS, "plain"), id));
});

test("the lit picture's pad goes back to his own voice, as a second tap does; another pad swaps", () => {
  assert.equal(fxForPad(5, EFFECTS, "kor"), "plain");
  assert.equal(fxForPad(0, EFFECTS, "kor"), "mus");
});

test("no pad is dead: pads past the pictures go back to his own voice", () => {
  for (let i = 10; i < 16; i++) assert.equal(fxForPad(i, EFFECTS, "robot"), "plain");
  assert.equal(fxForPad(12, EFFECTS, "plain"), "plain", "already his own voice: it stays so (the singer still pops)");
  assert.equal(fxForPad(-1, EFFECTS, "robot"), "plain");
});

test("the keyboard plays the same map: C is the first picture, every key does something", () => {
  assert.equal(fxForPad(keyPad(60), EFFECTS, "plain"), "mus");
  assert.equal(fxForPad(keyPad(69), EFFECTS, "plain"), "synger");
  for (let n = 36; n < 97; n++) {
    const p = keyPad(n);
    assert.ok(p >= 0 && p < 16);
  }
});

const tone = (hz: number, sr = 48000, n = 2048, amp = 0.3) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr));

test("his pitch: a sung note is heard within a few cents; silence and noise are not a note", () => {
  for (const hz of [196, 262, 392, 523, 880]) {
    const got = detectPitch(tone(hz), 48000);
    assert.ok(got !== null, `${hz} Hz heard`);
    assert.ok(Math.abs(hzToMidi(got!) - hzToMidi(hz)) < 0.3, `${hz} Hz → ${got}`);
  }
  assert.equal(detectPitch(new Float32Array(2048), 48000), null);
  assert.equal(detectPitch(tone(262, 48000, 2048, 0.005), 48000), null, "too quiet");
  let seed = 7;
  const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6);
  assert.equal(detectPitch(noise, 48000), null);
});

test("the ribbon's height: higher is higher, and an octave slip stays on the screen", () => {
  assert.ok(pitchHeight(523) > pitchHeight(262));
  for (const hz of [40, 80, 165, 262, 523, 1046, 2093, 4000]) {
    const h = pitchHeight(hz);
    assert.ok(h >= 0 && h <= 1, `${hz} Hz → ${h}`);
  }
});

test("a song's badge is the voice he used most in it", () => {
  assert.equal(mostUsed(new Map<EffectId, number>([["mus", 40], ["robot", 90], ["plain", 10]]), "plain"), "robot");
  assert.equal(mostUsed(new Map<EffectId, number>(), "plain"), "plain");
});
