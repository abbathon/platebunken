/**
 * The games' engine (engine.ts): a seeded generator, the three kinds of question and how an
 * answer is checked.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, shuffle, type Question } from "./engine.ts";

test("the generator is seeded: the same seed, the same numbers", () => {
  const a = rng(42), b = rng(42);
  const xs = Array.from({ length: 5 }, () => a.int(1, 100));
  assert.deepEqual(xs, Array.from({ length: 5 }, () => b.int(1, 100)));
  assert.ok(xs.every((x) => x >= 1 && x <= 100 && Number.isInteger(x)));
  const r = rng(7);
  assert.ok(Array.from({ length: 200 }, () => r.int(3, 5)).every((x) => x >= 3 && x <= 5));
  assert.deepEqual(shuffle([1, 2, 3, 4], rng(1)).sort(), [1, 2, 3, 4]);
});

test("a typed answer forgives case, spaces and a comma for a point; a number must be the number", () => {
  const q: Question = { kind: "type", prompt: "", answer: "14" };
  assert.equal(check(q, " 14 "), true);
  assert.equal(check(q, "014"), true);
  assert.equal(check(q, "41"), false);
  const d: Question = { kind: "type", prompt: "", answer: "2.5" };
  assert.equal(check(d, "2,5"), true);
  assert.equal(check(d, "2,50"), true);
  const w: Question = { kind: "type", prompt: "", answer: "katt", accept: ["pusekatt"] };
  assert.equal(check(w, " Katt"), true);
  assert.equal(check(w, "pusekatt"), true);
  assert.equal(check(w, "kat"), false);
});

test("a choice is right by its index; an order is right only whole", () => {
  assert.equal(check({ kind: "choose", prompt: "", choices: ["a", "b"], answer: 1 }, 1), true);
  assert.equal(check({ kind: "choose", prompt: "", choices: ["a", "b"], answer: 1 }, 0), false);
  const o: Question = { kind: "order", prompt: "", items: ["c", "a", "b"], answer: ["a", "b", "c"] };
  assert.equal(check(o, ["a", "b", "c"]), true);
  assert.equal(check(o, ["a", "c", "b"]), false);
});
