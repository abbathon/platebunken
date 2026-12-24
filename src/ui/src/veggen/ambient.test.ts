import { test } from "node:test";
import assert from "node:assert/strict";
import { FADE_MS, STILL_MS, ambientFor } from "./ambient.ts";

test("the light and the weather move while she is here, fade, and then stand still until a touch", () => {
  const at = (idleMs: number, rest: "awake" | "lytt" | "drift" = "awake", covered = false) => ambientFor({ idleMs, rest, covered });
  assert.equal(at(0), "moving");
  assert.equal(at(STILL_MS - 1), "moving");
  assert.equal(at(STILL_MS), "fading");
  assert.equal(at(STILL_MS + FADE_MS), "still");
  assert.equal(at(10 * STILL_MS, "lytt"), "moving", "the listening scene is made of it");
  assert.equal(at(0, "drift"), "still", "the weather window has its own sky");
  assert.equal(at(0, "awake", true), "still", "nobody sees it behind the shop");
  assert.equal(at(0, "lytt", true), "still");
});
