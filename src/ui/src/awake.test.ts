/**
 * The screen stays on while a child plays or sings, and only then (awake.ts).
 *
 *   node --test src/ui/src/awake.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAwake, type Lock } from "./awake.ts";

const settle = () => new Promise((r) => setImmediate(r));

function rig() {
  const s = { busy: false, refuse: false, asked: 0, locks: [] as (Lock & { released: boolean })[] };
  const look = createAwake(() => s.busy, async () => {
    s.asked++;
    if (s.refuse) throw new Error("NotAllowedError");
    const lock = { released: false, async release() { lock.released = true; } };
    s.locks.push(lock);
    return lock;
  });
  const held = () => s.locks.filter((l) => !l.released).length;
  return { s, held, async look() { look(); await settle(); } };
}

test("asked for once while he plays, and let go of when he has stopped", async () => {
  const r = rig();
  await r.look();
  assert.equal(r.s.asked, 0, "a quiet page never holds the screen");
  r.s.busy = true;
  await r.look(); await r.look();
  assert.deepEqual([r.s.asked, r.held()], [1, 1]);
  r.s.busy = false;
  await r.look();
  assert.equal(r.held(), 0);
});

test("the browser takes it back when the page was hidden: it is asked for again", async () => {
  const r = rig();
  r.s.busy = true;
  await r.look();
  r.s.locks[0].released = true;
  await r.look();
  assert.deepEqual([r.s.asked, r.held()], [2, 1]);
});

test("refused is tried again, and one that comes after he stopped is let go of at once", async () => {
  const r = rig();
  r.s.busy = true; r.s.refuse = true;
  await r.look();
  r.s.refuse = false;
  await r.look();
  assert.equal(r.held(), 1);

  const late = rig();
  late.s.busy = true;
  const asking = late.look();
  late.s.busy = false;
  await asking;
  assert.equal(late.held(), 0);
});
