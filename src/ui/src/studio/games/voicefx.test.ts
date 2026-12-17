// Syng med's rules: the pads and keys pick the ten voices, the ribbon's height, the shelf's songs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EFFECTS, SHELF_MAX, TAKE_FORGET_S, TAKE_MAX_S, TAKE_MIN_FRAMES, detectPitch, fxForPad, hzToMidi, mostUsed, pitchHeight, sungSoFar, takeDue, type EffectId } from "./voicefx.ts";
import { keyPad } from "./record.ts";

test("ten voices, each once, in the strip's order", () => {
  assert.equal(EFFECTS.length, 10);
  assert.equal(new Set(EFFECTS).size, 10);
  assert.deepEqual(EFFECTS.slice(0, 3), ["ekko", "hall", "kor"]);
});

test("pads 1–10 pick the ten pictures in order, from his own voice", () => {
  EFFECTS.forEach((id, i) => assert.equal(fxForPad(i, EFFECTS, "plain"), id));
});

test("the lit picture's pad goes back to his own voice, as a second tap does; another pad swaps", () => {
  assert.equal(fxForPad(2, EFFECTS, "kor"), "plain");
  assert.equal(fxForPad(3, EFFECTS, "kor"), "mus");
});

test("no pad is dead: pads past the pictures go back to his own voice", () => {
  for (let i = 10; i < 16; i++) assert.equal(fxForPad(i, EFFECTS, "robot"), "plain");
  assert.equal(fxForPad(12, EFFECTS, "plain"), "plain", "already his own voice: it stays so (the singer still pops)");
  assert.equal(fxForPad(-1, EFFECTS, "robot"), "plain");
});

test("the keyboard plays the same map: C is the first picture, every key does something", () => {
  assert.equal(fxForPad(keyPad(60), EFFECTS, "plain"), "ekko");
  assert.equal(fxForPad(keyPad(69), EFFECTS, "plain"), "hule");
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

test("a song goes on the shelf after about 3 s sung and 6 s quiet, or when he leaves having sung", () => {
  assert.equal(takeDue(30, 10, 12, 30), 0, "a word is not a song");
  assert.equal(takeDue(200, 10, 20, 24), 0, "still singing, or just a breath");
  assert.equal(takeDue(200, 10, 20, 26.5), 18, "from just before he started");
  assert.equal(takeDue(2000, 0, 60, 70), TAKE_MAX_S, "never more than the tape");
  assert.equal(takeDue(200, 10, 20, 21, true), 12.5, "leaving keeps it at once");
  assert.equal(takeDue(30, 10, 20, 21, true), 0, "leaving without singing keeps nothing");
  assert.ok(SHELF_MAX >= 1);
});

test("bits of noise with long quiet between never add up to a song; a song is never forgotten", () => {
  // A second of talk, then quiet: after TAKE_FORGET_S it counts for nothing.
  assert.equal(sungSoFar(60, 10, 10 + TAKE_FORGET_S - 1), 60, "a short breath keeps what he sang");
  assert.equal(sungSoFar(60, 10, 10 + TAKE_FORGET_S), 0, "long quiet forgets a few words");
  assert.equal(sungSoFar(TAKE_MIN_FRAMES, 10, 100), TAKE_MIN_FRAMES, "a real song waits for the shelf");
  assert.equal(sungSoFar(0, 0, 100), 0);
  // Three coughs a minute apart, a second each: never a song.
  let frames = 0, last = 0;
  for (const at of [0, 60, 120]) {
    frames = sungSoFar(frames, last, at);
    frames += 60; last = at + 1;
    assert.equal(takeDue(frames, at, last, last + 7), 0, `cough at ${at} s`);
  }
});

test("a song's badge is the voice he used most in it", () => {
  assert.equal(mostUsed(new Map<EffectId, number>([["mus", 40], ["robot", 90], ["plain", 10]]), "plain"), "robot");
  assert.equal(mostUsed(new Map<EffectId, number>(), "plain"), "plain");
});
