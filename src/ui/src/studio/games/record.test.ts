// The studio games: his echo, a record's demo beat, the tape's bars and the bar-line hand-over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BACK_MS, DEMO_STYLES, ECHO_CALLS, START_LAG, barSwitch, barsOf, echoes, freshSeconds, hisRecordPlays, keyPad, newest, sounds, styleFor, tapeIsEnough, untilItPlays } from "./record.ts";

const at = (beats: number[], jitter: number[] = []) => beats.map((b, i) => b * 0.5 + (jitter[i] ?? 0));

test("his echo: the same hits in about the same gaps; from three hits one more or fewer is fine", () => {
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 0.5, 1], [0, 0.04, -0.03])), true);
  assert.equal(echoes(at([0, 1]), at([0, 1], [0, 0.1])), true, "two hits: any two hits are the echo");
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 1, 1.25])), false);
  assert.equal(echoes(at([0, 1]), at([0, 0.5, 1, 1.5])), false);
  assert.equal(echoes(at([0, 1]), []), false);
  assert.equal(echoes(at([0, 0.5, 1, 2]), at([0, 0.5, 1])), true);
  assert.equal(echoes(at([0, 0.5, 1]), at([0, 0.5, 1, 1.5])), true);
  for (const c of ECHO_CALLS) assert.equal(echoes(at([...c]), at([...c])), true, "every call echoes itself");
});

test("a key stands in for a pad: middle C is pad 0, and the sixteen repeat up and down", () => {
  assert.equal(keyPad(60), 0);
  assert.equal(keyPad(75), 15);
  assert.equal(keyPad(76), 0);
  assert.equal(keyPad(59), 15);
});

test("a record keeps its demo beat: the same style every time, all three in use", () => {
  assert.equal(styleFor("qobuz://album/x"), styleFor("qobuz://album/x"));
  const seen = new Set(Array.from({ length: 60 }, (_, i) => styleFor(`qobuz://album/${i}`)));
  assert.deepEqual([...seen].sort(), [...DEMO_STYLES].sort());
});

test("only what played after the pick is his record: the start lag, unless it was already playing", () => {
  assert.equal(freshSeconds(100, 101, false), 0);
  assert.equal(freshSeconds(100, 100 + START_LAG + 9, false), 9);
  assert.equal(freshSeconds(100, 101, true), Infinity);
  const t = { rate: 10, mono: Float32Array.from({ length: 100 }, (_, i) => i) };
  assert.deepEqual([...newest(t, 0.5).mono], [95, 96, 97, 98, 99]);
  assert.equal(newest(t, Infinity).mono.length, 100);
});

test("the tape is enough at eight seconds; a paused speaker's silence is not music", () => {
  assert.equal(tapeIsEnough(null), false);
  assert.equal(tapeIsEnough({ rate: 10, mono: new Float32Array(79) }), false);
  assert.equal(tapeIsEnough({ rate: 10, mono: new Float32Array(80) }), true);
  assert.equal(sounds(new Float32Array(44100)), false);
  assert.equal(sounds(Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 10) * 0.2)), true);
});

test("the hand-over is on the next bar line, at least the lead away, and the count runs on at the new tempo", () => {
  // 120 bpm from t0 = 10: bars every 2 s. At 13.9 with 0.3 lead the next bar line is 16 (beat 12).
  const s = barSwitch(10, 120, 13.9, 100, 0.3);
  assert.equal(s.beat, 12);
  assert.equal(s.at, 16);
  // Under the new tempo the same bar line is still beat 12: t0 + 12 * 0.6 = 16.
  assert.ok(Math.abs(s.t0 + 12 * 0.6 - 16) < 1e-9);
  // Just before a bar line, inside the lead: the one after.
  assert.equal(barSwitch(10, 120, 15.8, 120, 0.3).at, 18);
  // Before the record has even started: its first beat.
  const early = barSwitch(10, 120, 9, 90, 0.3);
  assert.equal(early.at, 10); assert.equal(early.beat, 0); assert.equal(early.t0, 10);
  // Never in the past, whatever the numbers.
  for (const now of [10, 11.99, 12, 50.123]) assert.ok(barSwitch(10, 97, now, 133, 0.3).at >= now + 0.3 - 1e-9);
});

/** A beat at `bpm`: a loud kick on one, softer hits on two to four, starting `lead` s in. */
function beat(bpm: number, seconds: number, rate: number, lead = 0): Float32Array {
  const x = new Float32Array(Math.floor(seconds * rate));
  const b = 60 / bpm;
  for (let k = 0; lead + k * b < seconds; k++) {
    const at = Math.floor((lead + k * b) * rate), amp = k % 4 === 0 ? 0.9 : 0.25;
    for (let i = 0; i < 1200 && at + i < x.length; i++) x[at + i] += amp * Math.exp(-i / 200) * Math.sin(i * 0.3);
  }
  return x;
}

test("the record's bars in a tape: bar 1 on the kick, whole bars only", () => {
  const rate = 8000;
  const b = barsOf(beat(120, 11, rate, 0.75), rate, 120)!;
  // Beats at 0.75 + k/2; the kicks (every 4th) at 0.75, 2.75, …: bar 1 is at 0.75.
  assert.ok(Math.abs(b.start - 0.75) < 0.04, `start ${b.start}`);
  assert.equal(b.bars, Math.floor((11 - b.start) / 2));
  // A tape that starts mid-bar: the first kick is a beat and a half in.
  const c = barsOf(beat(100, 10, rate, 0.3).subarray(Math.floor(0.3 * rate) + Math.floor(0.6 * 2.5 * rate)), rate, 100)!;
  assert.ok(Math.abs(c.start - 0.6 * 1.5) < 0.05, `start ${c.start}`);
  assert.equal(barsOf(new Float32Array(rate), rate, 120), null, "half a second is not a bar");
});

test("from one game straight to the next: the record on its way back to the speaker is still the one he plays", () => {
  const now = 1_000_000, paused = { uri: "a", playing: false };
  const last = { uri: "a", playing: true, endedAt: now - 1500 };
  assert.equal(hisRecordPlays(paused, last, now), true, "the page still says paused");
  assert.equal(hisRecordPlays({ uri: "a", playing: true }, null, now), true);
  assert.equal(hisRecordPlays(paused, null, now), false, "paused, and no game before");
  assert.equal(hisRecordPlays(paused, { ...last, playing: false }, now), false, "it was paused in the game before too");
  assert.equal(hisRecordPlays(paused, { ...last, endedAt: now - BACK_MS }, now), false, "long since back: he paused it himself");
  assert.equal(hisRecordPlays({ uri: "b", playing: false }, last, now), false, "another record");
  assert.equal(hisRecordPlays({ uri: null, playing: false }, { ...last, uri: null }, now), false, "no record at all");
});

test("a record that begins in the middle of a game is waited for, for as long as the game is on", async () => {
  let looks = 0, waits = 0;
  const pause = async () => { waits++; };
  assert.equal(await untilItPlays({ playing: true }, () => true, pause), true);
  assert.equal(waits, 0, "already on: at once");
  assert.equal(await untilItPlays({ playing: false, playsNow: () => ++looks > 200 }, () => true, pause), true);
  assert.equal(waits, 200);
  let left = 3;
  assert.equal(await untilItPlays({ playing: false, playsNow: () => false }, () => --left > 0, pause), false, "he left the game");
  assert.equal(await untilItPlays({ playing: false }, () => true, pause), false, "nobody to ask");
});
