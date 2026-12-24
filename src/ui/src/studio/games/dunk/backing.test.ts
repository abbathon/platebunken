import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNES, styleOf } from "./backing.ts";
import { GROOVES, padDoes, partsOf } from "./grooves.ts";
import { DRUM_FACE, GROOVE_FACE, MEMBER } from "./art.ts";
import { DEMO_STYLES } from "../record.ts";

test("every groove has a tune of a bar, and a picture", () => {
  for (const g of GROOVES) {
    assert.match(TUNES[g.id].bass, /^[r5o.]{16}$/, g.id);
    assert.match(TUNES[g.id].chords, /^[x123.]{16}$/, g.id);
    assert.ok(GROOVE_FACE[g.id].length > 0);
  }
});

test("every drum of every groove is drawn on a pad and stands on the stage", () => {
  for (const g of GROOVES) for (const players of [1, 2] as const) {
    for (const [d] of partsOf(g, players)) {
      const drawn = d === "open" ? "hat" : d;   // the same cymbals, open
      assert.ok(Object.values(MEMBER).some((m) => m.includes(`data-drum="${drawn}"`)), `${g.id} ${d}`);
    }
    for (let i = 0; i < 16; i++) { const p = padDoes(i, g, players); if (p.does === "drum") assert.ok(DRUM_FACE[p.drum]); }
  }
});

test("the tune has the demo record's own chords, whichever it is", () => {
  for (const name of DEMO_STYLES) assert.equal(styleOf(name).chords.length, 4);
  assert.equal(styleOf("tape").bpm, 100);
});
