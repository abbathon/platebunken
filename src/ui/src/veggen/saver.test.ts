import { test } from "node:test";
import assert from "node:assert/strict";
import { CLOCK_STAY_MS, clockSpot } from "./saver.ts";

test("the clock moves on every few minutes, from side to side and never to the same spot twice running", () => {
  const a = clockSpot(0), b = clockSpot(CLOCK_STAY_MS), c = clockSpot(CLOCK_STAY_MS * 2 - 1);
  assert.deepEqual(clockSpot(CLOCK_STAY_MS - 1), a);
  assert.notEqual(a.side, b.side);
  assert.deepEqual(b, c);
  for (let i = 0; i < 12; i++) assert.notDeepEqual(clockSpot(i * CLOCK_STAY_MS), clockSpot((i + 1) * CLOCK_STAY_MS));
});
