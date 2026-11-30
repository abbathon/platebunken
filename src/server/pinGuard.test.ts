/**
 * The parent's PIN for writing a note (pinGuard.ts). A note is read aloud on her speaker, so
 * writing one takes a secret the page never ships, unlike GATE_PIN, which is a child gate.
 *
 *   node --test src/server/pinGuard.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPinGuard, validPin } from "./pinGuard.ts";

test("the right PIN passes; a wrong, missing or odd one does not", () => {
  const g = createPinGuard("246810", { now: () => 0 });
  assert.equal(g.check("246810"), "ok");
  assert.equal(g.check("246811"), "wrong");
  assert.equal(g.check(""), "wrong");
  assert.equal(g.check(undefined), "wrong");
  assert.equal(g.check(["246810"]), "wrong", "a header given twice is not a PIN");
});

test("five wrong tries lock it for fifteen minutes, even for the right PIN; then it opens", () => {
  let t = 0;
  const g = createPinGuard("246810", { now: () => t });
  for (let i = 0; i < 5; i++) assert.equal(g.check("000000"), "wrong");
  assert.equal(g.check("246810"), "locked");
  t = 14 * 60_000;
  assert.equal(g.check("246810"), "locked");
  t = 15 * 60_000 + 1;
  assert.equal(g.check("246810"), "ok");
});

test("a right PIN forgives the wrong tries before it", () => {
  const g = createPinGuard("246810", { now: () => 0 });
  for (let i = 0; i < 4; i++) g.check("000000");
  assert.equal(g.check("246810"), "ok");
  for (let i = 0; i < 4; i++) assert.equal(g.check("000000"), "wrong");
  assert.equal(g.check("246810"), "ok");
});

test("no PIN configured: every write is refused, never let through", () => {
  const g = createPinGuard("", { now: () => 0 });
  assert.equal(g.check(""), "unset");
  assert.equal(g.check("1234"), "unset");
});

test("a PIN is 6 to 12 digits", () => {
  assert.equal(validPin("246810"), true);
  assert.equal(validPin("123456789012"), true);
  assert.equal(validPin("1234"), false, "four digits fall to 10,000 guesses");
  assert.equal(validPin("12a456"), false);
  assert.equal(validPin(""), false);
});
