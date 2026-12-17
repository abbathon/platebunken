/**
 * The engine's held keys: his own, and the ones a track or a game plays. A Web Audio stand-in
 * answers every call; the keyboard instrument is a fake that writes down what it starts and stops.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { StudioEngine } from "./engine.ts";
import type { KeyInstrument } from "./synth.ts";

/** Anything asked of it is a function that returns another one; as a number it is 0. */
function anything(): unknown {
  const fn = () => proxy;
  const proxy: unknown = new Proxy(fn, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "state" ? "running" : proxy),
    set: () => true,
    apply: () => proxy,
  });
  return proxy;
}

function rig() {
  const log: string[] = [];
  let n = 0;
  const keys: KeyInstrument = {
    name: "fake",
    start: (_k, _d, note) => { const id = `${note}#${++n}`; log.push(`start ${id}`); return { stop: () => log.push(`stop ${id}`) }; },
  };
  const engine = new StudioEngine({ keys, context: anything() as AudioContext });
  return { engine, log };
}

test("a track playing the note he holds does not cut his note off", () => {
  const { engine, log } = rig();
  engine.keyOn(60, 1);                       // he holds middle C
  engine.keyOn(60, 1, 0, "played");          // the track plays C ...
  engine.keyOff(60, 0, "played");            // ... and lets go of its own
  assert.deepEqual(log, ["start 60#1", "start 60#2", "stop 60#2"], "his C still sounds");
  engine.keyOff(60);
  assert.deepEqual(log.at(-1), "stop 60#1");
});

test("only his own keys count as him holding something", () => {
  const { engine } = rig();
  engine.keyOn(64, 1, 0, "played");
  assert.equal(engine.held, false, "a track's chord is not him playing");
  assert.equal(engine.busy, true);
  engine.keyOn(67, 1);
  assert.equal(engine.held, true);
});

test("letting go of everything lets go of both", () => {
  const { engine, log } = rig();
  engine.keyOn(60, 1);
  engine.keyOn(62, 1, 0, "played");
  engine.allOff();
  assert.deepEqual(log.filter((l) => l.startsWith("stop")).sort(), ["stop 60#1", "stop 62#2"]);
  assert.equal(engine.busy, false);
});

test("a track stopped while he holds a chord lets go of the track's keys only", () => {
  const { engine, log } = rig();
  engine.keyOn(60, 1);
  engine.keyOn(64, 1, 0, "played");
  engine.allOff("played");
  assert.deepEqual(log.filter((l) => l.startsWith("stop")), ["stop 64#2"]);
  assert.equal(engine.held, true);
});

test("the studio's volume follows the speaker's, moves with the mix, and never passes the ceiling", async () => {
  const { volumeGain, VOLUME_RANGE_DB, MIX_STEP_DB } = await import("./engine.ts");
  const db = (g: number) => 20 * Math.log10(g);
  assert.equal(volumeGain(0), 0);
  assert.equal(volumeGain(-1), 0);
  assert.equal(volumeGain(1), 1);
  assert.ok(Math.abs(db(volumeGain(0.5)) + VOLUME_RANGE_DB / 2) < 1e-9);
  assert.ok(volumeGain(0.15) < volumeGain(0.5), "louder as it goes up");
  // The mix: a step is MIX_STEP_DB, either way.
  assert.ok(Math.abs(db(volumeGain(0.2, 1, 0.5)) - db(volumeGain(0.2, 0, 0.5)) - MIX_STEP_DB) < 1e-9);
  assert.ok(Math.abs(db(volumeGain(0.2, -2, 0.5)) - db(volumeGain(0.2, 0, 0.5)) + 2 * MIX_STEP_DB) < 1e-9);
  // Never above the record at his ceiling, however the mix is set.
  assert.equal(volumeGain(0.5, 2, 0.5), volumeGain(0.5, 0, 0.5));
  assert.ok(volumeGain(0.45, 2, 0.5) <= volumeGain(0.5, 0, 0.5));
});

test("the pitch knob plays in semitones, in tune at its middle, and centres again", () => {
  const detunes: number[] = [];
  const keys: KeyInstrument = { name: "fake", start: (k) => { detunes.push(k.detune); return { stop: () => {} }; } };
  const engine = new StudioEngine({ keys, context: anything() as AudioContext });
  const pitch = (value: number) => { engine.knob({ kind: "knob", index: 2, value }); engine.keyOn(60, 1); engine.keyOff(60); };
  pitch(63 / 127);
  pitch(1);
  pitch(0.8);
  engine.centrePitch();
  engine.keyOn(62, 1);
  assert.equal(detunes[0], 0, "the knob's 63 is in tune");
  assert.equal(detunes[1], 1200);
  assert.equal(detunes[2] % 100, 0, "a whole semitone");
  assert.equal(detunes[3], 0, "centred");
});
