/**
 * The page reloads itself when it has broken, and not in a loop (recover.ts).
 *
 *   node --test src/ui/src/recover.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { HEALTHY_AFTER_MS, RELOAD_DELAYS_MS, nextReload } from "./recover.ts";

test("the first failure reloads after a moment", () => {
  const r = nextReload(null, 1_000_000);
  assert.equal(r.delayMs, RELOAD_DELAYS_MS[0]);
  assert.deepEqual(r.record, { count: 1, at: 1_000_000 });
});

test("a page that keeps failing backs off, and stops at the longest wait", () => {
  let rec: { count: number; at: number } | null = null, now = 0;
  const waits: number[] = [];
  for (let i = 0; i < RELOAD_DELAYS_MS.length + 3; i++) {
    const r = nextReload(rec, now);
    waits.push(r.delayMs);
    rec = r.record;
    now += r.delayMs + 500;   // it reloads, and throws again half a second in
  }
  assert.deepEqual(waits.slice(0, RELOAD_DELAYS_MS.length), [...RELOAD_DELAYS_MS]);
  assert.ok(waits.slice(RELOAD_DELAYS_MS.length).every((w) => w === RELOAD_DELAYS_MS.at(-1)));
  assert.ok(RELOAD_DELAYS_MS.at(-1)! >= 60_000, "a broken build must not reload every few seconds all night");
});

test("a page that then ran well for a while starts from the short wait again", () => {
  const first = nextReload(null, 0);
  const second = nextReload(first.record, first.delayMs + 1_000);
  assert.equal(second.delayMs, RELOAD_DELAYS_MS[1]);
  const later = nextReload(second.record, second.record.at + second.delayMs + HEALTHY_AFTER_MS + 1);
  assert.equal(later.delayMs, RELOAD_DELAYS_MS[0]);
});

test("a record that is not one (storage cleared, or written by something else) is no record", () => {
  for (const junk of [undefined, {}, { count: "3", at: 1 }, { count: -1, at: 5 }, { count: 2, at: Number.NaN }]) {
    assert.equal(nextReload(junk as never, 50).delayMs, RELOAD_DELAYS_MS[0]);
  }
});
