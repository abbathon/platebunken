/**
 * The arithmetic behind the studio's sound, kept out of Web Audio so it can be tested here.
 *
 * Two of these guard a child's ears rather than taste: the limiter's ceiling curve, which is
 * the last thing between a full-velocity drum hit and the speaker, and the voice cap, which is
 * what stops ten fists on a keyboard from piling up into one loud, stuck chord.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BankSlots, CEILING, KNOBS, MAX_KEY_VOICES, PENTATONIC, VoicePool, ceilingCurve, knobStep, mtof, toBands, velocityGain,
} from "./voices.ts";

test("the velocity curve: soft is soft but never silent, full is exactly one", () => {
  assert.equal(velocityGain(1), 1);
  assert.ok(velocityGain(0) > 0, "a hit a child barely lands still makes a sound");
  assert.ok(velocityGain(0.05) < 0.2);
  for (let v = 0; v < 1; v += 0.05) assert.ok(velocityGain(v + 0.05) > velocityGain(v), `rises at ${v}`);
});

test("the velocity curve clamps what it is handed", () => {
  assert.equal(velocityGain(3), 1);
  assert.equal(velocityGain(-1), velocityGain(0));
  assert.equal(velocityGain(NaN), velocityGain(0));
});

test("bank 3 is sixteen notes of one pentatonic scale, rising, so it cannot play a wrong note", () => {
  assert.equal(PENTATONIC.length, 16);
  const classes = new Set(PENTATONIC.map((n) => n % 12));
  assert.deepEqual([...classes].sort((a, b) => a - b), [0, 2, 4, 7, 9], "C major pentatonic");
  for (let i = 1; i < PENTATONIC.length; i++) assert.ok(PENTATONIC[i] > PENTATONIC[i - 1]);
});

test("mtof: A4 is 440 and an octave doubles", () => {
  assert.equal(mtof(69), 440);
  assert.equal(mtof(81), 880);
});

test("the voice pool takes up to its cap, then steals the oldest", () => {
  const p = new VoicePool<string>(3);
  assert.equal(p.add(60, "a"), null);
  assert.equal(p.add(62, "b"), null);
  assert.equal(p.add(64, "c"), null);
  assert.deepEqual(p.add(65, "d"), { note: 60, voice: "a" }, "the oldest is handed back to be stopped");
  assert.equal(p.size, 3);
  assert.deepEqual(p.notes(), [62, 64, 65]);
});

test("the same key again replaces its own voice rather than stacking a second", () => {
  const p = new VoicePool<string>(3);
  p.add(60, "a");
  p.add(62, "b");
  assert.deepEqual(p.add(60, "a2"), { note: 60, voice: "a" });
  assert.equal(p.size, 2);
  assert.deepEqual(p.notes(), [62, 60], "and it counts as the newest now");
});

test("letting go removes the voice; letting go of nothing is nothing", () => {
  const p = new VoicePool<string>(3);
  p.add(60, "a");
  assert.equal(p.remove(60), "a");
  assert.equal(p.remove(60), null);
  assert.equal(p.size, 0);
});

test("clear hands back every voice so each can be stopped", () => {
  const p = new VoicePool<string>(4);
  p.add(60, "a"); p.add(61, "b");
  assert.deepEqual(p.clear().sort(), ["a", "b"]);
  assert.equal(p.size, 0);
});

test("the keyboard is capped at about ten voices", () => {
  assert.ok(MAX_KEY_VOICES >= 8 && MAX_KEY_VOICES <= 12);
});

test("the ceiling curve never leaves the ceiling, whatever goes in", () => {
  // A WaveShaper clamps input outside -1..1 to the curve's end points, so the curve's own
  // maximum IS the output's maximum. That is the whole guarantee.
  const c = ceilingCurve(1025, CEILING);
  assert.ok(CEILING < 1 && CEILING > 0.5);
  for (const y of c) assert.ok(Math.abs(y) <= CEILING + 1e-6, `curve point ${y}`);
  assert.ok(Math.abs(c[0] + CEILING) < 1e-3 && Math.abs(c[c.length - 1] - CEILING) < 1e-3, "it reaches the ceiling at the ends");
});

test("the ceiling curve leaves ordinary levels alone and never folds back", () => {
  const n = 1025, c = ceilingCurve(n, CEILING);
  const at = (x: number) => c[Math.round(((x + 1) / 2) * (n - 1))];
  assert.ok(Math.abs(at(0)) < 1e-6, "silence in, silence out");
  assert.ok(Math.abs(at(0.3) - 0.3) < 0.01, "a normal level passes untouched");
  for (let i = 1; i < n; i++) assert.ok(c[i] >= c[i - 1], `monotonic at ${i}`);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(c[i] + c[n - 1 - i]) < 1e-6, "symmetric");
});

test("a knob moves within 0..1 whichever way it reports", () => {
  assert.equal(knobStep(0.5, { kind: "knob", index: 0, value: 0.8 }), 0.8);
  assert.equal(knobStep(0.5, { kind: "knob", index: 0, delta: 4 }), 0.5 + 4 / 64);
  assert.equal(knobStep(0.99, { kind: "knob", index: 0, delta: 10 }), 1);
  assert.equal(knobStep(0.01, { kind: "knob", index: 0, delta: -10 }), 0);
});

test("every knob has a starting position that already sounds right", () => {
  // "They sound fun at any position" (plan §1) — and before anyone turns them, they must not
  // sound broken: no echo, no filter, no pitch shift.
  for (const k of KNOBS) assert.ok(k.initial >= 0 && k.initial <= 1, k.name);
  assert.equal(KNOBS.find((k) => k.name === "pitch")!.initial, 0.5, "pitch starts in the middle, untransposed");
});

test("analyser bins become 48 bands 0..1, and silence is all zero", () => {
  const bins = new Uint8Array(512);
  const out = new Float32Array(48);
  assert.equal(toBands(bins, 48_000, out), false, "nothing to draw");
  assert.ok(out.every((v) => v === 0));
  bins.fill(255);
  assert.equal(toBands(bins, 48_000, out), true);
  assert.ok(out.every((v) => v === 1));
});

test("a low tone lights the low bands, not the high ones", () => {
  const bins = new Uint8Array(512);   // fftSize 1024 at 48 kHz: 46.9 Hz per bin
  bins[2] = 255;                       // ~94 Hz
  const out = new Float32Array(48);
  toBands(bins, 48_000, out);
  const lit = [...out].map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  assert.ok(lit.length > 0 && Math.max(...lit) < 12, `lit bands ${lit}`);
});

/* ── the three banks, and his chop on bank 2 ─────────────────────────────── */

test("a chop on bank 2 is not replaced by the fun sounds arriving after it", () => {
  const kit = (name: string) => ({ name, pads: [] });
  const banks = new BankSlots([kit("drums-synth"), kit("fun-synth"), kit("notes-synth")]);
  banks.setSamples(0, kit("drums"));
  banks.setChop(kit("chop-1"));            // his stored chop loaded first ...
  banks.setSamples(1, kit("fun"));         // ... and the animal sounds decoded after it
  assert.equal(banks.get(1).name, "chop-1", "bank 2 stays his chop");
  assert.equal(banks.get(0).name, "drums");
  banks.setChop(kit("chop-2"));            // a new chop replaces the old one
  assert.equal(banks.get(1).name, "chop-2");
});

test("without a chop, samples replace the synthesised banks as they arrive", () => {
  const kit = (name: string) => ({ name, pads: [] });
  const banks = new BankSlots([kit("a"), kit("b"), kit("c")]);
  assert.equal(banks.hasChop, false);
  banks.setSamples(1, kit("fun"));
  banks.setSamples(2, kit("marimba"));
  assert.deepEqual([0, 1, 2].map((b) => banks.get(b as 0 | 1 | 2).name), ["a", "fun", "marimba"]);
});

test("cycleKit: the next kit, wrapping round; the first when the current is none of them", async () => {
  const { cycleKit } = await import("./voices.ts");
  assert.deepEqual(cycleKit(["a", "b", "c"], "a"), { kit: "b", at: 1 });
  assert.deepEqual(cycleKit(["a", "b", "c"], "c"), { kit: "a", at: 0 });
  assert.deepEqual(cycleKit(["a", "b"], "synth"), { kit: "a", at: 0 });
  assert.equal(cycleKit([], "a"), null);
});

test("BankSlots: a kit chosen with › plays even over his chop, and the chop is still there to come back to", async () => {
  const { BankSlots } = await import("./voices.ts");
  const s = new BankSlots(["d", "f", "n"]);
  s.setChop("chop");
  s.setSamples(1, "robots");          // a sample load does not replace his chop
  assert.equal(s.get(1), "chop");
  s.select(1, "robots");              // his choice does
  assert.equal(s.get(1), "robots");
  assert.equal(s.chop, "chop");
});

test("the pitch knob: a wide in-tune middle, whole semitones, one octave each way", async () => {
  const { pitchCents, PITCH_DEAD } = await import("./voices.ts");
  assert.equal(pitchCents(63 / 127), 0, "the JP-1's 63 is in tune");
  assert.equal(pitchCents(64 / 127), 0, "and so is 64");
  assert.equal(pitchCents(0.5 + PITCH_DEAD), 0);
  assert.equal(pitchCents(0.5 - PITCH_DEAD), 0);
  assert.equal(pitchCents(1), 1200);
  assert.equal(pitchCents(0), -1200);
  for (let i = 0; i <= 127; i++) {
    const c = pitchCents(i / 127);
    assert.ok(Math.abs(c % 100) === 0, `${i}: whole semitones only`);
    if (i) assert.ok(c >= pitchCents((i - 1) / 127), "never runs backwards");
  }
});
