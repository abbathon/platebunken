/**
 * The box's sleeves (sleeves.ts): every kit › can reach has one, each its own, and none has a
 * word on it — he cannot read, and a cover is how he tells the kits apart.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { KITS } from "./samples.ts";
import { SLEEVE_NAMES, sleeveOf } from "./sleeves.ts";

test("every kit on every bank has a sleeve of its own, and so has his chop", () => {
  for (const name of [...KITS.flat(), "chop"]) assert.ok(SLEEVE_NAMES.includes(name), `${name} has no sleeve`);
});

test("no two sleeves look the same, and each has a label for the parent", () => {
  const arts = SLEEVE_NAMES.map((n) => sleeveOf(n).art);
  assert.equal(new Set(arts).size, arts.length);
  for (const n of SLEEVE_NAMES) assert.ok(sleeveOf(n).label.length > 0, n);
});

test("a sleeve is a picture: no text, no images to fetch, no script", () => {
  for (const n of SLEEVE_NAMES) {
    const { art } = sleeveOf(n);
    assert.doesNotMatch(art, /<(text|tspan|image|script|foreignObject)\b/i, n);
    assert.doesNotMatch(art, /\{[ABG]\}|NaN|undefined/, `${n}: a colour or a number was not filled in`);
  }
});

test("the synthesised stand-ins wear the sleeve of the kit that replaces them", () => {
  assert.equal(sleeveOf("drums"), sleeveOf(KITS[0][0]));
  assert.equal(sleeveOf("notes"), sleeveOf(KITS[2][0]));
  assert.equal(sleeveOf("fun"), sleeveOf(KITS[1][0]));
});
