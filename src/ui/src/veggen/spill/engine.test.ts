/**
 * The games' engine (engine.ts): a seeded generator, the three kinds of question and how an
 * answer is checked.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, roundLine, rungStars, shuffle, type Question } from "./engine.ts";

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
  const u: Question = { kind: "type", prompt: "", answer: "90", unit: "min" };
  assert.ok(check(u, "90") && check(u, "90 min") && !check(u, "9 min"), "the unit may be typed too");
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
  // A word that comes twice is two tiles, one with a mark she cannot see: either may go first.
  const twice: Question = { kind: "order", prompt: "", items: ["as\u200b", "as", "tall"], answer: ["as", "tall", "as\u200b"] };
  assert.equal(check(twice, ["as\u200b", "tall", "as"]), true);
  assert.equal(check(twice, ["as", "as\u200b", "tall"]), false);
});

test("the round's line counts what was asked, not what a round usually holds, and says nothing of time", () => {
  assert.equal(roundLine(7, 10), "7 av 10 riktige på første forsøk");
  assert.equal(roundLine(6, 6), "6 av 6 riktige på første forsøk", "a round of only six says six");
});

/* ── a round is made from its seed ── */
import { gist, roundQuestions, ROUND, type Game } from "./engine.ts";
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

test("the same question with its choices in another order is the same question", () => {
  const a: Question = { kind: "choose", prompt: "p", choices: ["x", "y"], answer: 0 }, b: Question = { kind: "choose", prompt: "p", choices: ["y", "x"], answer: 1 };
  assert.equal(gist(a), gist(b));
  assert.notEqual(gist(a), gist({ ...a, answer: 1 }), "another answer is another question");
  assert.notEqual(gist(a), gist({ ...a, visual: "<svg/>" }), "so is another picture");
  assert.equal(gist({ ...a, about: "mus" }), gist({ ...b, prompt: "q", about: "mus" }), "and about says it outright");
  const small: Game = { id: "s", subject: "norsk", name: "", about: "", levels: [2], make: (_, r) => ({ kind: "type", prompt: String(r.int(1, 4)), answer: "1" }) };
  assert.equal(roundQuestions(small, 2, 1).length, 4, "a game with four questions asks four, and stops");
});

test("no key and no answer is right more than four times in a round", () => {
  const lopsided: Game = { id: "l", subject: "matte", name: "", about: "", levels: [2], make: (_, r) => ({ kind: "choose", prompt: String(r.int(1, 9999)), choices: ["<", ">", "="], answer: r.next() < 0.8 ? 0 : r.int(1, 2) }) };
  for (let seed = 1; seed <= 20; seed++) {
    const qs = roundQuestions(lopsided, 2, seed);
    assert.equal(qs.length, ROUND);
    for (const k of [0, 1, 2]) assert.ok(qs.filter((q) => q.answer === k).length <= 4);
  }
});

test("the row that explains two stars shows two, and says so: lit when she has them, never half", () => {
  for (const [n, says] of [[1, "Én stjerne"], [2, "To stjerner"], [3, "Tre stjerner"]] as const) for (const got of [true, false]) {
    const h = rungStars(n, got);
    assert.equal(h.match(/<i/g)?.length, n);
    assert.equal(h.match(/class=on/g)?.length ?? 0, got ? n : 0);
    assert.ok(h.includes(`aria-label="${says}, ${got ? "du har" : "ikke ennå"}"`), h);
  }
});
