/** The microphone in every mode, its rules (openMic.ts): node --test src/ui/src/studio/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MIC_VOICES, feedLevel, nextVoice, voiceLevel, voiceOnKnob } from "./openMic.ts";
import { volumeGain } from "./engine.ts";

test("the voice is 3 dB over the record, and 3 dB under it at his ceiling", () => {
  const top = 0.5, over = (l: number) => 20 * Math.log10(voiceLevel(volumeGain(l, 0, top), volumeGain(top, 0, top)));
  assert.ok(Math.abs(over(0.1) - 2.9) < 0.1, String(over(0.1)));
  assert.ok(Math.abs(over(0.5) + 3) < 0.1, String(over(0.5)));
  assert.ok(over(0.3) <= 3);
  assert.equal(voiceLevel(0, 1), 0, "silent is silent");
});

test("the knob's turn is split in four, and N goes round", () => {
  assert.deepEqual([0, 0.24, 0.26, 0.6, 0.99, 1].map(voiceOnKnob), ["mus", "mus", "kjempe", "robot", "romvesen", "romvesen"]);
  let v = MIC_VOICES[0] as (typeof MIC_VOICES)[number];
  for (let k = 0; k < 4; k++) v = nextVoice(v);
  assert.equal(v, "mus");
});

test("the feed: silence and a stopped speaker are 0, a loud wave is loud", () => {
  const frame = (on: number, wave: number[]) => new Uint8Array([on, ...new Array(48).fill(9), ...wave]);
  assert.ok(feedLevel(frame(1, new Array(64).fill(128))) < 0.01);
  assert.equal(feedLevel(frame(0, new Array(64).fill(255))), 0);
  assert.ok(feedLevel(frame(1, Array.from({ length: 64 }, (_, i) => (i % 2 ? 255 : 0)))) > 0.95);
  assert.equal(feedLevel(new Uint8Array(3)), 0);
});
