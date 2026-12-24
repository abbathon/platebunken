/** A game's colours from a cover (colours.ts): node --test src/ui/src/studio/games/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { gameColours, hueOf } from "./colours.ts";

test("hues, from what a canvas gives", () => {
  assert.equal(hueOf("rgb(255, 0, 0)"), 0);
  assert.equal(Math.round(hueOf("rgb(0 128 255)")!), 210);
  assert.equal(hueOf("#00ff00"), 120);
  assert.equal(hueOf("rgb(90, 92, 91)"), null, "a grey has none");
  assert.equal(hueOf("nonsense"), null);
});

test("three shades of one red are one colour: the others are the theme's", () => {
  const c = gameColours(["rgb(111, 15, 15)", "rgb(140, 40, 45)", "rgb(90, 60, 200)"]);
  assert.ok(c[0]?.includes("rgb(111, 15, 15)"));
  assert.equal(c[1], null);
  assert.ok(c[2]);
});

test("a colourful cover keeps its three, a grey one has none", () => {
  assert.equal(gameColours(["#e02020", "#20b040", "#2040e0"]).filter(Boolean).length, 3);
  assert.deepEqual(gameColours(["rgb(80, 80, 80)"]), [null, null, null]);
  assert.deepEqual(gameColours([]), [null, null, null]);
});
