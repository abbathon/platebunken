/**
 * The parent's view of what the kiosk's studio hears (studioMonitor.ts): the cables, the
 * microphones, the audio latency and the last raw MIDI messages. It exists for the day the pad
 * arrives (docs/research/12-jp1-midi.md, "measure on arrival"), without a terminal.
 *
 * Two rules: the kiosk sends raw messages only while a parent is looking, and nothing a page
 * posts is trusted to be the right shape.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MONITOR_ARM_MS, MONITOR_KEEP, createStudioMonitor } from "./studioMonitor.ts";

function setup() {
  let now = 1_000_000;
  const m = createStudioMonitor(() => now);
  return { m, advance: (ms: number) => { now += ms; }, now: () => now };
}

const FACTS = {
  devices: [{ id: "JP1-0-0", name: "JP-1", port: "JP-1 MIDI 1", role: "pads" }],
  mics: ["MIC VOX Mono"], mic: "MIC VOX Mono",
  audio: { baseLatency: 0.0107, outputLatency: 0.032, sampleRate: 48000 },
};
const msg = (n: number) => ({ at: 5000 + n, port: "JP1-0-0", bytes: [0x99, 36, n % 128] });

test("the kiosk is not asked for messages until a parent looks, and stops being asked after", () => {
  const { m, advance } = setup();
  assert.deepEqual(m.report(FACTS), { monitor: false });
  m.watch();
  assert.deepEqual(m.report(FACTS), { monitor: true });
  advance(MONITOR_ARM_MS - 1);
  assert.equal(m.report(FACTS).monitor, true);
  advance(2);
  assert.equal(m.report(FACTS).monitor, false, "nobody has looked for a while");
});

test("the parent sees what the kiosk last said, and how long ago", () => {
  const { m, advance, now } = setup();
  assert.equal(m.watch().kiosk, null, "nothing yet");
  m.report(FACTS);
  advance(3000);
  const seen = m.watch();
  assert.deepEqual(seen.kiosk, { ...FACTS, at: now() - 3000 });
  assert.equal(seen.now, now());
});

test("raw messages are kept, newest last, and only so many", () => {
  const { m } = setup();
  m.watch();
  m.report({ ...FACTS, messages: [msg(1), msg(2)] });
  m.report({ ...FACTS, messages: [msg(3)] });
  assert.deepEqual(m.watch().messages.map((x) => x.bytes[2]), [1, 2, 3]);
  m.report({ ...FACTS, messages: Array.from({ length: MONITOR_KEEP + 50 }, (_, i) => msg(i)) });
  const kept = m.watch().messages;
  assert.equal(kept.length, MONITOR_KEEP);
  assert.equal(kept[kept.length - 1].bytes[2], (MONITOR_KEEP + 49) % 128);
});

test("messages sent while nobody is looking are not kept", () => {
  const { m } = setup();
  m.report({ ...FACTS, messages: [msg(1)] });
  assert.deepEqual(m.watch().messages, []);
});

test("whatever a page posts, only the expected shape gets through", () => {
  const { m } = setup();
  m.watch();
  for (const bad of [null, 7, "x", [], { devices: "no", mics: 5, audio: "fast", messages: "many" }]) {
    assert.doesNotThrow(() => m.report(bad));
  }
  m.report({
    devices: [{ id: "<b>x</b>".repeat(40), name: 5, port: null, role: "admin" }, "junk", ...Array(100).fill({ id: "a", name: "b" })],
    mics: ["ok", 5, "y".repeat(500)],
    mic: { no: 1 },
    audio: { baseLatency: "0.01", outputLatency: Infinity, sampleRate: 48000 },
    messages: [{ at: "now", port: "p", bytes: [1, 2, 3] }, { at: 1, port: "p", bytes: [1, 2] }, { at: 1, port: "p", bytes: [999, 2, 3] }, { at: 2, port: 9, bytes: [0x90, 1, 2] }],
  });
  const seen = m.watch();
  assert.equal(seen.kiosk!.devices.length, 32);
  assert.ok(seen.kiosk!.devices[0].id.length <= 80);
  assert.equal(seen.kiosk!.devices[0].name, "");
  assert.equal(seen.kiosk!.devices[0].role, "keys");
  assert.deepEqual(seen.kiosk!.mics.map((x) => x.length), [2, 100]);
  assert.equal(seen.kiosk!.mic, null);
  assert.deepEqual(seen.kiosk!.audio, { baseLatency: null, outputLatency: null, sampleRate: 48000 });
  assert.deepEqual(seen.messages, [{ at: 2, port: "", bytes: [0x90, 1, 2] }]);
});
