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

test("the studio's volume follows the speaker's: silent at 0, full at 100, 25 dB down at 50", async () => {
  const { volumeGain } = await import("./engine.ts");
  assert.equal(volumeGain(0), 0);
  assert.equal(volumeGain(-1), 0);
  assert.equal(volumeGain(1), 1);
  assert.equal(volumeGain(2), 1);
  assert.ok(Math.abs(20 * Math.log10(volumeGain(0.5)) + 25) < 1e-9);
  assert.ok(volumeGain(0.15) < volumeGain(0.5), "louder as it goes up");
});
