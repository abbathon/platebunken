/**
 * The studio screen's state: what the pads, keys and knobs look like after what he played, and
 * what the disc behind the cover says the record is doing. screen.ts only draws these numbers.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KEY_COUNT, KEY_HI, KEY_LO, MAX_BURSTS, PULSE_GAP_MS, PulseGate, ScreenState, entersStudio, isBlack, keyIndex,
  GAME_PADS, PAD_FLOOR, PAD_REPEAT_S, knobTone, padAt, padOfGame, recordDisplay, stepBackTo,
} from "./screen-state.ts";
import { KNOBS } from "./voices.ts";

test("the drawn keyboard is the Yamaha's 37 keys, C to C, with 15 black keys", () => {
  assert.equal(KEY_COUNT, 37);
  assert.equal(KEY_LO % 12, 0);
  assert.equal(KEY_HI % 12, 0);
  let black = 0;
  for (let n = KEY_LO; n <= KEY_HI; n++) if (isBlack(n)) black++;
  assert.equal(black, 15);
});

test("a key lights its own key, and an octave-shifted key lights the same name", () => {
  assert.equal(keyIndex(KEY_LO), 0);
  assert.equal(keyIndex(60), 12);
  assert.equal(keyIndex(KEY_HI), 36);
  assert.equal(keyIndex(KEY_LO - 12), 0, "one octave down folds onto the bottom C");
  assert.equal(keyIndex(KEY_HI + 1), keyIndex(KEY_HI - 11), "C# above the top folds onto a C#");
  assert.equal(keyIndex(KEY_HI + 12), 36, "the C above the top is the top C");
  for (let n = 0; n <= 127; n++) {
    const i = keyIndex(n);
    assert.ok(i >= 0 && i < KEY_COUNT, `note ${n}`);
    assert.equal((KEY_LO + i) % 12, n % 12, `note ${n} keeps its name`);
  }
  assert.equal(keyIndex(-1), -1);
  assert.equal(keyIndex(128), -1);
  assert.equal(keyIndex(Number.NaN), -1);
});

test("pads are drawn top row first; pad 0 is bottom-left, as on the JP-1", () => {
  assert.equal(padAt(3, 0), 0);
  assert.equal(padAt(3, 3), 3);
  assert.equal(padAt(0, 0), 12);
  assert.equal(padAt(0, 3), 15);
  const all = new Set<number>();
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) all.add(padAt(r, c));
  assert.equal(all.size, 16);
});

test("a pad hit lights the pad and brings its bank up", () => {
  const s = new ScreenState();
  const hit = s.apply({ kind: "pad", bank: 2, index: 5, velocity: 0.7 });
  assert.deepEqual(hit, { kind: "pad", bank: 2, index: 5, velocity: 0.7 });
  assert.equal(s.bank, 2);
  assert.equal(s.pad[5], 1);
  assert.equal(s.apply({ kind: "pad", bank: 0, index: 16, velocity: 1 }), null, "no seventeenth pad");
  assert.equal(s.bank, 2, "a pad that is not there changes nothing");
});

test("the bank chosen on screen holds until a pad from another bank arrives", () => {
  const s = new ScreenState();
  s.setBank(1);
  assert.equal(s.bank, 1);
  s.apply({ kind: "pad", bank: 0, index: 0, velocity: 1 });
  assert.equal(s.bank, 0);
});

test("a held key stays lit; let go, it falls back to dark", () => {
  const s = new ScreenState();
  s.apply({ kind: "key", note: 60, velocity: 0.8, on: true });
  for (let i = 0; i < 100; i++) s.decay(0.05);
  assert.equal(s.key[12], 1, "five seconds held is still fully lit");
  assert.deepEqual([...s.heldKeys()], [12]);
  assert.equal(s.apply({ kind: "key", note: 60, velocity: 0, on: false }), null, "letting go is not a hit");
  assert.equal(s.holding, false);
  let lit = true;
  for (let i = 0; i < 100 && lit; i++) lit = s.decay(0.05);
  assert.equal(lit, false, "and then nothing is drawing");
  assert.equal(s.key[12], 0);
});

test("two notes folded onto one key: the key stays lit until both are let go", () => {
  const s = new ScreenState();
  s.apply({ kind: "key", note: 60, velocity: 1, on: true });
  s.apply({ kind: "key", note: 72 + 24, velocity: 1, on: true });   // C7, folds to C6
  s.apply({ kind: "key", note: 48, velocity: 1, on: true });
  s.apply({ kind: "key", note: 36, velocity: 1, on: true });         // C2, folds to C3 = key 0
  s.apply({ kind: "key", note: 48, velocity: 0, on: false });
  assert.ok(s.heldKeys().has(0), "C2 still holds the bottom C");
  s.releaseAll();
  assert.equal(s.heldKeys().size, 0);
});

test("a hit fades and nothing accumulates: the same pad hit twice is as lit as once", () => {
  const s = new ScreenState();
  s.apply({ kind: "pad", bank: 0, index: 3, velocity: 1 });
  s.apply({ kind: "pad", bank: 0, index: 3, velocity: 1 });
  assert.equal(s.pad[3], 1);
  s.decay(0.2);
  assert.ok(s.pad[3] > 0 && s.pad[3] < 1);
  for (let i = 0; i < 60; i++) s.decay(0.05);
  assert.equal(s.pad[3], 0);
});

test("knobs follow the JP-1, absolute or endless, and stay inside 0..1", () => {
  const s = new ScreenState();
  assert.deepEqual(s.knobs, KNOBS.map((k) => k.initial));
  s.apply({ kind: "knob", index: 0, value: 0.25 });
  assert.equal(s.knobs[0], 0.25);
  assert.equal(s.knob[0], 1, "a turned knob lights");
  s.apply({ kind: "knob", index: 1, delta: 64 });
  assert.equal(s.knobs[1], 1, "already open; past the end it stays at the end");
  s.apply({ kind: "knob", index: 2, delta: -16 });
  assert.equal(s.knobs[2], 0.25);
  assert.equal(s.apply({ kind: "knob", index: 8, value: 1 }), null);
  assert.equal(s.knobs.length, 8);
});

test("knob colours: the three that change the sound wear the three instrument colours", () => {
  assert.deepEqual([0, 1, 2].map(knobTone).sort(), ["k1", "k2", "k3"]);
  assert.deepEqual([3, 4].map(knobTone), ["w", "w"], "the amp's two, in the keys' white");
  for (let i = 5; i < 8; i++) assert.equal(knobTone(i), "print");
});

test("safe flashing: a pad drummed fast stays lit instead of flashing dark and light", () => {
  const s = new ScreenState();
  const hit = () => s.apply({ kind: "pad", bank: 0, index: 7, velocity: 1 });
  hit();
  let lowest = 1;
  // Eight hits a second for two seconds, in 1/60 s frames.
  for (let f = 1; f <= 120; f++) {
    s.decay(1 / 60);
    if (f % 8 === 0) hit();
    else if (f > 8) lowest = Math.min(lowest, s.pad[7]);
  }
  assert.ok(lowest >= PAD_FLOOR, `fell to ${lowest.toFixed(2)} between hits`);
  // A single hit, left alone, still falls all the way back.
  const t = new ScreenState();
  t.apply({ kind: "pad", bank: 0, index: 1, velocity: 1 });
  for (let i = 0; i < 120; i++) t.decay(1 / 60);
  assert.equal(t.pad[1], 0);
  // And a drummed pad goes dark once the drumming stops.
  for (let i = 0; i < 180; i++) s.decay(1 / 60);
  assert.equal(s.pad[7], 0);
  assert.ok(PAD_REPEAT_S >= 1 / 3);
});

test("the disc says what the record is doing", () => {
  const base = { hasRecord: true, playing: true, active: false };
  assert.equal(recordDisplay({ ...base, hasRecord: false, mode: "mix" }), "off");
  assert.equal(recordDisplay({ ...base, hasRecord: false, mode: "duck", active: true }), "off");
  assert.equal(recordDisplay({ ...base, mode: "mix" }), "playing");
  assert.equal(recordDisplay({ ...base, mode: "mix", active: true }), "playing", "mix leaves the record alone");
  assert.equal(recordDisplay({ ...base, mode: "duck" }), "playing", "nothing is ducked while he is quiet");
  assert.equal(recordDisplay({ ...base, mode: "duck", active: true }), "ducked");
  assert.equal(recordDisplay({ ...base, mode: "pause", active: true }), "paused");
  assert.equal(recordDisplay({ ...base, mode: "pause" }), "playing", "and it carries on when he stops");
  assert.equal(recordDisplay({ ...base, playing: false, mode: "mix" }), "paused");
});

test("the instrument is the way in, from the crate or a record, never from settings", () => {
  const pad = { kind: "pad", bank: 0, index: 0, velocity: 1 } as const;
  const keyOn = { kind: "key", note: 60, velocity: 1, on: true } as const;
  const keyOff = { kind: "key", note: 60, velocity: 0, on: false } as const;
  const knob = { kind: "knob", index: 0, value: 0.5 } as const;
  assert.equal(entersStudio(pad, "crate"), true);
  assert.equal(entersStudio(keyOn, "album"), true);
  assert.equal(entersStudio(keyOff, "crate"), false);
  assert.equal(entersStudio(knob, "crate"), false);
  assert.equal(entersStudio(pad, "admin"), false);
  assert.equal(entersStudio(pad, "studio"), false, "already there");
});

test("safe flashing: the disc pulses at most three times a second", () => {
  const g = new PulseGate();
  let pulses = 0;
  // A child drumming at twenty hits a second for two seconds.
  for (let t = 0; t < 2000; t += 50) if (g.take(t)) pulses++;
  assert.ok(pulses <= 6, `${pulses} pulses in two seconds`);
  assert.ok(pulses >= 5, "but it does answer");
  assert.ok(PULSE_GAP_MS >= 1000 / 3);
  assert.ok(MAX_BURSTS > 0 && MAX_BURSTS <= 32);
});

test("the transport keys: ▶ plays the loop, ■ ends a recording, then stops, then clears; ● is not theirs", async () => {
  const { studioKey } = await import("./screen-state.ts");
  const calls: string[] = [];
  const m = (looping: boolean, recording: boolean) => ({
    view: () => ({ looping, recording }),
    toggleLoop: () => calls.push("loop"), haltLoop: () => calls.push("halt"), clearLoop: () => calls.push("clear"),
    toggleRecord: () => calls.push("record"),
  });
  studioKey(2, m(false, false)); studioKey(2, m(true, false));          // ▶: on (or on again), and on stays on
  assert.deepEqual(calls.splice(0), ["loop"]);
  studioKey(3, m(true, true));                                           // ■ while recording: the take ends, the loop plays on
  studioKey(3, m(true, false));                                          // ■: the loop stops, his beat is kept
  studioKey(3, m(false, false));                                         // ■ again, already stopped: now it is cleared
  assert.deepEqual(calls.splice(0), ["record", "halt", "clear"]);
  studioKey(4, m(false, false)); studioKey(4, m(true, true));             // ● is the microphone
  studioKey(0, m(true, true)); studioKey(1, m(true, true));             // ‹ › are main.ts's
  assert.deepEqual(calls, []);
});

test("KNOB BANK 2's first knob is the mix: five steps across its turn", async () => {
  const { mixFromKnob } = await import("./screen-state.ts");
  assert.deepEqual([0, 0.2, 0.5, 0.8, 1].map(mixFromKnob), [-2, -1, 0, 1, 2]);
});

test("the chooser: every game has a pad of its own, eight on the two rows nearest him and the new ones above", () => {
  assert.equal(new Set(GAME_PADS).size, GAME_PADS.length);
  assert.deepEqual(GAME_PADS.map(padOfGame), GAME_PADS.map((_, i) => i));
  // Learned by heart: these stay for good. On the third row Snurr has 9, Lysløypa 10, Dunk 11, Rop refrenget 12, and Synge 13 on the fourth.
  assert.deepEqual(GAME_PADS.slice(0, 8), ["kjempe", "bokstav", "telle", "konsert", "papegoye", "syng", "remiks", "band"]);
  assert.deepEqual(["snurr", "loype", "dunk", "refreng", "synge"].map((g) => padOfGame(g) + 1), [9, 10, 11, 12, 13]);
  assert.equal(padOfGame("nothing we have"), -1);
  // Pads 0-7 are the two bottom rows on screen and on the JP-1.
  const bottom = [2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => padAt(r, c))).sort((a, b) => a - b);
  assert.deepEqual(bottom, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test("‹ and Esc are one step back: game, chooser, pads, crate", () => {
  assert.equal(stepBackTo({ game: true, panel: "games" }), "games");
  assert.equal(stepBackTo({ game: false, panel: "games" }), "pads");
  assert.equal(stepBackTo({ game: false, panel: "tracks" }), "pads");
  assert.equal(stepBackTo({ game: false, panel: "box" }), "pads");
  assert.equal(stepBackTo({ game: false, panel: "pads" }), "crate");
});
