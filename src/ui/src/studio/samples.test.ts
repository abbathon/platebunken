/**
 * The sample banks: every file a bank names is there, and pitched instruments play every note
 * they are asked for from a recording close by.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PENTATONIC } from "./voices.ts";
import { DRUM_FILES, FUN_FILES, MARIMBA_ROOTS, PIANO_ROOTS, nearestRoot, noteNumber } from "./samples.ts";

const DIR = fileURLToPath(new URL("../../public/studio/samples/", import.meta.url));

test("note names", () => {
  assert.equal(noteNumber("C4"), 60);
  assert.equal(noteNumber("G2"), 43);
  assert.equal(noteNumber("B4"), 71);
});

test("each pad bank names sixteen files, and they are all shipped", () => {
  for (const files of [DRUM_FILES, FUN_FILES]) {
    assert.equal(files.length, 16);
    assert.equal(new Set(files).size, 16, "no pad repeats another");
    for (const f of files) assert.ok(existsSync(DIR + f), f);
  }
  for (const n of MARIMBA_ROOTS) assert.ok(existsSync(`${DIR}marimba/${n}.ogg`), n);
  for (const n of PIANO_ROOTS) assert.ok(existsSync(`${DIR}piano/${n}.ogg`), n);
  assert.ok(existsSync(DIR + "CREDITS.md"));
});

test("a recorded note plays at its own speed", () => {
  assert.deepEqual(nearestRoot(60, [48, 60, 72]), { root: 60, rate: 1 });
});

test("an octave up from the only root is double speed", () => {
  assert.equal(nearestRoot(72, [60]).rate, 2);
});

test("a tie goes to the root below", () => {
  assert.equal(nearestRoot(54, [48, 60]).root, 48);
});

test("bank 3's marimba never stretches a note more than four semitones", () => {
  const roots = MARIMBA_ROOTS.map(noteNumber);
  for (const n of PENTATONIC) {
    const { root } = nearestRoot(n, roots);
    assert.ok(Math.abs(n - root) <= 4, `${n} from ${root}`);
  }
});

test("the piano covers the PSS-A50's whole range within four semitones", () => {
  const roots = PIANO_ROOTS.map(noteNumber);
  for (let n = 36; n <= 84; n++) assert.ok(Math.abs(n - nearestRoot(n, roots).root) <= 4, String(n));
});
