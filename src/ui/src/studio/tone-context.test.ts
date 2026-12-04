/**
 * Tone.js on the engine's AudioContext (maker.ts). Importing Tone makes a context of its own at
 * once (its index runs getContext() for the old Transport/Destination exports): a second real
 * AudioContext, with a ticker, that nothing used and nothing closed.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { toneAdopter } from "./tone-context.ts";

function fakeTone() {
  const log: string[] = [];
  let current = "import-time";
  return {
    log,
    setContext(raw: string, disposeOld = false) {
      if (disposeOld) log.push(`dispose ${current}`);
      current = `tone(${raw})`;
    },
    getContext: () => current,
  };
}

test("the context Tone made on import is disposed when the engine's is adopted, once", () => {
  const tone = fakeTone();
  const adopt = toneAdopter();
  assert.equal(adopt(tone, "engine-1"), "tone(engine-1)");
  assert.deepEqual(tone.log, ["dispose import-time"]);
  // The studio off and on again: the last maker disposed its own context in stop(); the
  // global now points at that one, which must not be disposed a second time here.
  assert.equal(adopt(tone, "engine-2"), "tone(engine-2)");
  assert.deepEqual(tone.log, ["dispose import-time"]);
});
