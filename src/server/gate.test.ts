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
import { isClean, passesExplicit, policyFor } from "./gate.ts";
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

test("the three explicit filters", () => {
  for (const [f, clean, marked, unmarked] of [["strict", true, false, false], ["marked", true, false, true], ["off", true, true, true]] as const) {
    assert.equal(passesExplicit(f, false), clean, `${f}: clean`);
    assert.equal(passesExplicit(f, true), marked, `${f}: marked explicit`);
    assert.equal(passesExplicit(f, null), unmarked, `${f}: unmarked`);
    assert.equal(passesExplicit(f, undefined), unmarked, `${f}: no field at all`);
  }
  assert.throws(() => passesExplicit("loose" as never, false));
});

test("the default open filter is marked: unmarked passes, marked explicit does not", () => {
  const p = policyFor("open-with-review");
  assert.equal(p.explicitFilter, "marked");
  assert.equal(p.mayPlay(a("A", null), none), true);
  assert.equal(p.mayPlay(a("A", true), none), false);
  assert.equal(p.mayPlay(a("A", false), blocking("A")), false, "the block list applies in every mode");
  assert.equal(policyFor("open-with-review", "off").mayPlay(a("A", true), blocking("A")), false, "even with the filter off");
});

test("open-with-review, strict: plays and pins only what is clean and not blocked", () => {
  const p = policyFor("open-with-review", "strict");
  assert.equal(p.mayPlay(a("A", false), none), true);
  assert.equal(p.mayPlay(a("A", true), none), false);
  assert.equal(p.mayPlay(a("A", null), none), false, "absent is never clean");
  assert.equal(p.mayPlay(null, none), false, "an album the store has never seen has no marking at all");
  assert.equal(p.mayPlay(a("A", false), blocking("A")), false);
  assert.equal(p.maySelfPin(a("A", false), none), true);
  assert.equal(p.maySelfPin(a("A", false), blocking("A")), false);
  assert.equal(p.maySelfPin(a("A", null), none), false);
});

test("approval ignores the filter entirely", () => {
  for (const f of ["strict", "marked", "off"] as const) {
    assert.deepEqual(policyFor("approval", f).filterSearch([a("A", false)], none), []);
    assert.equal(policyFor("approval", f).maySelfPin(a("A", false), none), false);
  }
});

test("open-with-review, strict: search hides explicit, unmarked and blocked results, in order", () => {
  const p = policyFor("open-with-review", "strict");
  const results = [a("A", false), a("B", true), a("C", null), a("D", false), a("E", false)];
  assert.deepEqual(p.filterSearch(results, blocking("D")).map((r) => r.artist), ["A", "E"]);
});

test("an unknown gate is refused rather than defaulted", () => {
  // A typo must not quietly become the open gate — or the closed one, which would hide the bug.
  assert.throws(() => policyFor("open" as never));
  assert.throws(() => policyFor("open-with-review", "loose" as never));
});
