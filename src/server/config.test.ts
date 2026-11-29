/**
 * Reading the environment.
 *
 * One test here is worth the file on its own: an unset variable must fall back to its default
 * and not to zero. `Number("")` is 0, so the obvious `isFinite` guard silently turned every
 * missing value into zero — which for VOLUME_CEILING means the crate goes permanently silent,
 * for MA_PORT means a connection to port 0, and for neither is there a log line saying so.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { intFrom, clamp, listenbrainzTokens, tokenEnvKey } from "./config.ts";

test("an unset variable falls back to its default, not to zero", () => {
  assert.equal(intFrom("", 50), 50);
  assert.equal(intFrom("   ", 50), 50);
});

test("a set variable wins over the default", () => {
  assert.equal(intFrom("45", 50), 45);
  assert.equal(intFrom(" 45 ", 50), 45);
  assert.equal(intFrom("0", 50), 0);
});

test("a malformed variable falls back rather than becoming NaN", () => {
  // NaN propagates: a NaN ceiling makes every comparison against it false, so a volume clamp
  // written with Math.min stops clamping and says nothing about it.
  for (const bad of ["loud", "50%", "--", "1,5"]) assert.equal(intFrom(bad, 50), 50);
});

test("clamp keeps a value inside its bounds either way round", () => {
  assert.equal(clamp(120, 0, 100), 100);
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(50, 0, 100), 50);
});

/* ── a ListenBrainz token per profile (plan §5.8) ─────────────────────── */

test("a profile's token variable is its id upper-cased, with a dash written as an underscore", () => {
  assert.equal(tokenEnvKey("child_b"), "LISTENBRAINZ_TOKEN__CHILD_B");
  assert.equal(tokenEnvKey("kid-2"), "LISTENBRAINZ_TOKEN__KID_2");
});

test("the default profile keeps LISTENBRAINZ_TOKEN and never reads a __ variable", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__CHILD_A: "other" }, "child_a", ["child_a"]);
  assert.equal(tokens.get("child_a"), "his");
});

test("each other profile gets its own variable, and none when it is missing or empty", () => {
  const { tokens, warnings } = listenbrainzTokens("his", {
    LISTENBRAINZ_TOKEN__CHILD_B: " hers ", LISTENBRAINZ_TOKEN__CHILD_C: "",
  }, "child_a", ["child_a", "child_b", "child_c", "child_d"]);
  assert.equal(tokens.get("child_b"), "hers");
  assert.equal(tokens.get("child_c"), "");
  assert.equal(tokens.get("child_d"), "");
  assert.deepEqual(warnings, []);
});

test("two ids that map to one variable both get no token, and it is said", () => {
  const { tokens, warnings } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__KID_2: "t" }, "child_a", ["kid-2", "kid_2"]);
  assert.equal(tokens.get("kid-2"), "");
  assert.equal(tokens.get("kid_2"), "");
  assert.equal(warnings.length, 2);
  assert.ok(!warnings.join(" ").includes('"t"'), "no token in the log");
});

test("a near-twin of the default id cannot read a token meant for the default profile", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__CHILD_A: "x" }, "child_a", ["child_a", "child-a"]);
  assert.equal(tokens.get("child-a"), "");
  assert.equal(tokens.get("child_a"), "his");
});

test("her token may never be his: a copy of his token is refused for her, and he keeps his", () => {
  const { tokens, warnings } = listenbrainzTokens("same", { LISTENBRAINZ_TOKEN__CHILD_B: "same" }, "child_a", ["child_a", "child_b"]);
  assert.equal(tokens.get("child_a"), "same");
  assert.equal(tokens.get("child_b"), "");
  assert.equal(warnings.length, 1);
  assert.ok(!warnings[0]!.includes("same token as another profile's; child_a"), "the default profile is never the one refused");
});

test("two other profiles holding one token both lose it", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__B: "t", LISTENBRAINZ_TOKEN__C: "t" }, "a", ["a", "b", "c"]);
  assert.equal(tokens.get("b"), "");
  assert.equal(tokens.get("c"), "");
  assert.equal(tokens.get("a"), "his");
});
