import { test } from "node:test";
import assert from "node:assert/strict";
import { STALE_MS, backWord, closesAt, inRound, stale, type At } from "./tabletLogic.ts";

const ALL: At[] = ["wall", "hub", "levels", "play", "week", "step", "done", "room"];

test("the two tabs stand on the covers and the games' first page, and everywhere else there is a way back", () => {
  assert.deepEqual(ALL.filter((a) => backWord(a) === null), ["wall", "hub"]);
  assert.equal(backWord("levels"), "Alle spillene");
  assert.equal(backWord("play"), "Slutt");
});

test("a page that has slept for an hour is loaded anew, but never from under a round or a drawing", () => {
  assert.equal(stale(STALE_MS - 1, "wall"), false);
  assert.deepEqual(ALL.filter((a) => stale(STALE_MS, a)), ["wall", "hub", "levels", "done"]);
});

test("at bedtime the games close; a round has a quarter of an hour to end, and the covers stay", () => {
  assert.deepEqual(ALL.filter((a) => !closesAt(a, 0)), ["wall", "play", "week", "step"]);
  assert.deepEqual(ALL.filter((a) => !closesAt(a, 15)), ["wall"]);
  assert.ok(ALL.filter(inRound).every((a) => !closesAt(a, null)));
});
