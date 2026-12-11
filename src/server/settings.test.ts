/**
 * The studio's settings: off by default, and validated on the way out of the store.
 *
 * "Off by default" is the promise that the record player as the younger child uses it today
 * does not change until the parent turns the studio on (plan, top). A bad stored value must
 * fall back to the quiet choice — studio off, record mixed — never to something that pauses
 * or ducks a record nobody asked to change.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { setSettings } from "../store/crate.ts";
import { DEFAULTS, DUCK_PERCENTS, STUDIO_RECORD_MODES, load, save } from "./settings.ts";

test("the studio is off, and the record mixed, until the parent says otherwise", () => {
  assert.equal(DEFAULTS.studioEnabled, false);
  assert.equal(DEFAULTS.studioRecordMode, "mix");
  assert.equal(DEFAULTS.studioDuckPercent, 50);
  const s = load(openStore(":memory:"));
  assert.equal(s.studioEnabled, false);
  assert.equal(s.studioRecordMode, "mix");
  assert.equal(s.studioDuckPercent, 50);
});

test("the three record modes, and the duck depths, are the ones offered", () => {
  assert.deepEqual([...STUDIO_RECORD_MODES], ["mix", "duck", "pause"]);
  assert.deepEqual([...DUCK_PERCENTS], [25, 50, 75]);
});

test("valid studio settings are stored and come back", () => {
  const db = openStore(":memory:");
  const s = save(db, { studioEnabled: true, studioRecordMode: "pause", studioDuckPercent: 75 });
  assert.equal(s.studioEnabled, true);
  assert.equal(s.studioRecordMode, "pause");
  assert.equal(s.studioDuckPercent, 75);
});

test("a stored value nobody offered falls back to the quiet choice", () => {
  const db = openStore(":memory:");
  setSettings(db, { studioEnabled: "yes", studioRecordMode: "mute", studioDuckPercent: 100 });
  const s = load(db);
  assert.equal(s.studioEnabled, false);
  assert.equal(s.studioRecordMode, "mix");
  assert.equal(s.studioDuckPercent, 50);
});

test("the microphone is found by itself and every knob is absolute until the parent says otherwise", () => {
  const s = load(openStore(":memory:"));
  assert.equal(s.studioMic, "");
  assert.deepEqual(s.studioKnobs, Array(8).fill("absolute"));
});

test("a chosen microphone and each knob's encoding are stored and come back", () => {
  const db = openStore(":memory:");
  const s = save(db, { studioMic: "  MIC VOX ", studioKnobs: ["twos", "offset", "sign", "absolute"] });
  assert.equal(s.studioMic, "MIC VOX");
  assert.deepEqual(s.studioKnobs, ["twos", "offset", "sign", "absolute", "absolute", "absolute", "absolute", "absolute"]);
});

test("a bad stored microphone or knob encoding falls back to the defaults", () => {
  const db = openStore(":memory:");
  setSettings(db, { studioMic: 7, studioKnobs: ["guess", 3, "twos", ...Array(20).fill("offset")] });
  const s = load(db);
  assert.equal(s.studioMic, "");
  assert.deepEqual(s.studioKnobs.slice(0, 3), ["absolute", "absolute", "twos"]);
  assert.equal(s.studioKnobs.length, 8, "eight knobs, never more");
  setSettings(db, { studioMic: "x".repeat(500), studioKnobs: "twos" });
  assert.equal(load(db).studioMic.length, 100);
  assert.deepEqual(load(db).studioKnobs, Array(8).fill("absolute"));
  setSettings(db, { studioMic: "mic\u0000<script>" });
  assert.equal(load(db).studioMic, "mic<script>", "control characters go; the page escapes the rest");
});

test("studioMix: whole steps from -2 to +2, anything else is 0", async () => {
  const db = openStore(":memory:");
  assert.equal(load(db).studioMix, 0);
  assert.equal(save(db, { studioMix: 2 }).studioMix, 2);
  assert.equal(save(db, { studioMix: -2 }).studioMix, -2);
  for (const bad of [3, -3, 1.5, "1", null]) assert.equal(save(db, { studioMix: bad }).studioMix, 0, String(bad));
});
