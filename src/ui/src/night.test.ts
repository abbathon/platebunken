import { test } from "node:test";
import assert from "node:assert/strict";
import { soonLine, wakeLine } from "./night.ts";

test("what the pages say about bedtime", () => {
  assert.equal(wakeLine("07:00"), "Våkner klokka 7");
  assert.equal(wakeLine("06:30"), "Våkner klokka 6.30");
  assert.equal(wakeLine(null), "Våkner klokka 7");
  assert.equal(soonLine(5), "Om 5 minutter sover alt unntatt musikken.");
  assert.equal(soonLine(1), "Om ett minutt sover alt unntatt musikken.");
});
