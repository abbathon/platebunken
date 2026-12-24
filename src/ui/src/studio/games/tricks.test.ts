/** The voice room's pads (tricks.ts): node --test src/ui/src/studio/games/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CREATURES, EVERYONE, TRICK_FACE, nextCreature, onPad, padOfDigit, padOfVoice, sizeRate } from "./tricks.ts";
import { EFFECTS } from "./voicefx.ts";

test("every voice has a pad, the mouse is first, and all sixteen do something", () => {
  assert.deepEqual([...CREATURES], [...EFFECTS], "one order on both kiosks");
  assert.deepEqual(onPad(0), { voice: "mus" });
  for (let i = 0; i < 16; i++) assert.ok(onPad(i), `pad ${i + 1}`);
  assert.equal(onPad(16), null);
  assert.equal(onPad(-1), null);
  assert.equal(Object.keys(TRICK_FACE).length, 6);
});

test("a voice, its pad, its digit and back", () => {
  for (const v of [...CREATURES, "plain"] as const) assert.deepEqual(onPad(padOfVoice(v)), { voice: v });
  assert.deepEqual(["1", "2", "9", "0"].map(padOfDigit), [0, 1, 8, 9]);
  assert.equal(padOfDigit("a"), -1);
});

test("N goes round, and from his own voice to the mouse", () => {
  assert.equal(nextCreature("plain"), "mus");
  assert.equal(nextCreature("mus"), "kjempe");
  assert.equal(nextCreature(CREATURES[9]), "mus");
  assert.ok(EVERYONE.every((v) => (CREATURES as readonly string[]).includes(v)));
});

test("the size knob: as said in the middle, an octave either way at the ends", () => {
  assert.equal(sizeRate(0.5), 1);
  assert.equal(sizeRate(0.53), 1, "nearly the middle is the middle");
  assert.equal(sizeRate(1), 2);
  assert.equal(sizeRate(0), 0.5);
});
