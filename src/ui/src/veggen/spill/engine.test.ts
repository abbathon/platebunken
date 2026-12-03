/**
 * The games' engine (engine.ts): a seeded generator, the three kinds of question and how an
 * answer is checked.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, roundLine, shuffle, starsFor, type Question } from "./engine.ts";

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

test("stars and the round's line count what was asked, not what a round usually holds", () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(8, 10), 2);
  assert.equal(starsFor(6, 10), 1);
  assert.equal(starsFor(5, 10), 0);
  assert.equal(starsFor(6, 6), 3, "a short round, all right");
  assert.equal(starsFor(0, 0), 0);
  assert.equal(roundLine(7, 10, 130), "7 av 10 riktige · 2 min");
  assert.equal(roundLine(6, 6, 20), "6 av 6 riktige · 1 min", "a game with only six different questions says six");
});

/* ── a round can be made again from its seed (Les opp reads the question from the server) ── */
import { roundQuestions, ROUND } from "./engine.ts";
import { GAMES } from "./games.ts";

test("a round is the same ten questions every time it is made from the same seed", () => {
  for (const g of GAMES) {
    const level = g.levels[0];
    const a = roundQuestions(g, level, 123456), b = roundQuestions(g, level, 123456);
    assert.deepEqual(a, b, g.id);
    assert.ok(a.length >= 1 && a.length <= ROUND);
    assert.notDeepEqual(roundQuestions(g, level, 654321).map((q) => JSON.stringify(q)), a.map((q) => JSON.stringify(q)), `${g.id}: another seed, another round`);
  }
});
