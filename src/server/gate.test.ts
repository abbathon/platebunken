/**
 * The gate-policy seam (docs/plans/2026-11-29-studio-and-sibling.md §5.5).
 *
 *   node --test src/server/
 *
 * Two policies, and the thing being defended is the asymmetry between them: the younger
 * child's crate has exactly one door, and the older child's open gate must never become a
 * second door into it. The explicit rule is "absent is never clean": an album Qobuz said
 * nothing about is treated as explicit.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isClean, policyFor } from "./gate.ts";
import type { BlockList } from "../store/blocks.ts";

const none: BlockList = { size: 0, isBlocked: () => false, matching: () => [] };
const blocking = (artist: string): BlockList => ({ size: 1, isBlocked: (a) => a.artist === artist, matching: () => [] });

const a = (artist: string, explicit: boolean | null) => ({ artist, title: `${artist} LP`, explicit });

test("only an album marked clean is clean: unknown counts as explicit", () => {
  assert.equal(isClean(false), true);
  assert.equal(isClean(true), false);
  assert.equal(isClean(null), false);
  assert.equal(isClean(undefined), false);
});

test("approval: the child never pins, never searches, and play is unchanged", () => {
  const p = policyFor("approval");
  assert.equal(p.maySelfPin(a("A", false), none), false);
  assert.deepEqual(p.filterSearch([a("A", false), a("B", null)], none), [], "search is off for him");
  // His boundary is upstream, at the crate: the page only ever has uris that were approved.
  // Play is NOT re-checked here, so what he can press today plays exactly as it did.
  assert.equal(p.mayPlay(a("A", true), none), true);
  assert.equal(p.mayPlay(null, none), true);
});

test("open-with-review: plays and pins only what is clean and not blocked", () => {
  const p = policyFor("open-with-review");
  assert.equal(p.mayPlay(a("A", false), none), true);
  assert.equal(p.mayPlay(a("A", true), none), false);
  assert.equal(p.mayPlay(a("A", null), none), false, "absent is never clean");
  assert.equal(p.mayPlay(null, none), false, "an album the store has never seen has no marking at all");
  assert.equal(p.mayPlay(a("A", false), blocking("A")), false);
  assert.equal(p.maySelfPin(a("A", false), none), true);
  assert.equal(p.maySelfPin(a("A", false), blocking("A")), false);
  assert.equal(p.maySelfPin(a("A", null), none), false);
});

test("open-with-review: search hides explicit, unmarked and blocked results, in order", () => {
  const p = policyFor("open-with-review");
  const results = [a("A", false), a("B", true), a("C", null), a("D", false), a("E", false)];
  assert.deepEqual(p.filterSearch(results, blocking("D")).map((r) => r.artist), ["A", "E"]);
});

test("an unknown gate is refused rather than defaulted", () => {
  // A typo must not quietly become the open gate — or the closed one, which would hide the bug.
  assert.throws(() => policyFor("open" as never));
});
