/**
 * The visualiser rests when there is nothing to draw (visualiser.ts).
 *
 *   node --test src/ui/src/visualiser.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepDrawing } from "./visualiser.ts";

test("the frame loop runs while something sounds, and while the bars are still falling", () => {
  assert.equal(keepDrawing(true, 0), true, "sound has begun; the bars rise on the next frame");
  assert.equal(keepDrawing(false, 0.4), true, "the music stopped; the bars fall first");
});

test("silent and settled, it stops: no frame is asked for until there is sound again", () => {
  assert.equal(keepDrawing(false, 0), false);
  assert.equal(keepDrawing(false, 0.009), false);
});
