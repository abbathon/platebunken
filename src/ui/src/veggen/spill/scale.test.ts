import { test } from "node:test";
import assert from "node:assert/strict";
import { roomScale } from "./engine.ts";

test("the games' room grows with the screen, and is never smaller than it is drawn", () => {
  assert.equal(roomScale(1800, 1020), 1);
  assert.ok(Math.abs(roomScale(2560, 1440) - 1440 / 1020) < 0.02, "her panel: as large as its height allows");
  assert.equal(roomScale(1280, 720), 1, "a small screen scrolls");
  assert.equal(roomScale(2560, 1020), 1, "wide and low: the height decides");
  assert.equal(roomScale(7680, 4320), 2);
});
