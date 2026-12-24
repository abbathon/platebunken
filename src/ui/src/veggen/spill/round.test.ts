/** A round with what she missed in it (round.ts), and the week's own games (ukas.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, gist, ROUND, roundQuestions, type Game } from "./engine.ts";
import { GAMES } from "./games.ts";
import { BACK, buildRound, keyOf, onceMore, type Ref } from "./round.ts";
import { tableName, weekGames } from "./ukas.ts";
import { factText } from "./fact.ts";

/** Questions 0, 3 and 7 of an old round, as the server keeps them. */
const missedIn = (g: Game, level: number, seed: number, at = [0, 3, 7]): Ref[] => {
  const qs = roundQuestions(g, level, seed);
  return at.filter((i) => i < qs.length).map((i) => ({ seed, i, key: keyOf(qs[i]) }));
};

test("nothing missed: the round is the ten its seed makes", () => {
  for (const g of GAMES) assert.deepEqual(buildRound(g, g.levels[0], 99).qs.map((a) => a.q), roundQuestions(g, g.levels[0], 99));
});

test("what she missed another day is among the ten, never first, and no question comes twice; last where a text keeps the rest together", () => {
  for (const g of GAMES) for (const level of g.levels) {
    const again = missedIn(g, level, 1234), { qs, gone } = buildRound(g, level, 777, again);
    assert.deepEqual(gone, []);
    assert.equal(qs.length, ROUND, `${g.id} ${level}`);
    const at = again.map((m) => qs.findIndex((a) => a.key === m.key));
    assert.deepEqual(at, g.round ? [7, 8, 9] : [1, 4, 7], `${g.id} ${level}`);
    assert.equal(new Set(qs.map((a) => gist(a.q))).size, ROUND);
    // Each can be made again from what the server is told.
    for (const a of qs) assert.equal(keyOf(roundQuestions(g, level, a.seed)[a.i]), a.key);
  }
});

test("three at most, the longest ago first; the rest wait for the next round", () => {
  const g = GAMES[0], again = missedIn(g, 3, 5, [0, 1, 2, 3, 4]);
  const { qs } = buildRound(g, 3, 6, again);
  assert.equal(BACK, 3);
  assert.deepEqual(qs.filter((a) => a.seed === 5).map((a) => a.key), again.slice(0, 3).map((m) => m.key));
});

test("a question the games no longer make is let go, and the next one takes its place", () => {
  const g = GAMES[0], [a, b] = missedIn(g, 2, 5, [0, 1]);
  const { qs, gone } = buildRound(g, 2, 6, [{ ...a, key: "changed" }, { seed: 5, i: 99, key: "nosuch" }, b]);
  assert.deepEqual(gone, ["changed", "nosuch"]);
  assert.equal(qs.length, ROUND);
  assert.equal(qs.filter((x) => x.key === b.key).length, 1);
});

test("the second time the right answer is the same and the choices lie anew; numbers stay in order", () => {
  let moved = 0;
  for (const g of GAMES) for (const level of g.levels) {
    const { qs } = buildRound(g, level, 31), second = onceMore(qs, 32);
    second.forEach((b, i) => {
      const a = qs[i];
      assert.equal(factText(b.q), factText(a.q));
      if (a.q.kind === "choose" && b.q.kind === "choose") {
        assert.deepEqual([...b.q.choices].sort(), [...a.q.choices].sort());
        if (/^\d+$/.test(a.q.choices[0])) assert.deepEqual(b.q.choices, a.q.choices);
        else if (b.q.answer !== a.q.answer) moved++;
      }
    });
  }
  assert.ok(moved > 50);
});

test("a game that makes its rounds whole keeps them so: what comes back is asked last", () => {
  const make: Game["make"] = (_, r) => ({ kind: "type", prompt: String(r.int(1, 9999)), answer: "1" });
  const g = { id: "t", subject: "norsk", name: "", about: "", levels: [2], make, round: (l, r) => Array.from({ length: ROUND }, () => make(l, r)) } as Game;
  const { qs } = buildRound(g, 2, 6, [{ seed: 5, i: 0, key: keyOf(roundQuestions(g, 2, 5)[0]) }]);
  assert.deepEqual([qs.length, qs.at(-1)?.seed, qs[0].seed], [ROUND, 5, 6]);
});

// ── Ukas øving ──────────────────────────────────────────────────────
test("no week, or an empty one: no games", () => {
  for (const u of [null, undefined, { week: 2, tables: [], words: [] }]) assert.deepEqual(weekGames(u), []);
});

test("the times table: one table is its ten facts, each once; two share the round", () => {
  assert.deepEqual([[7], [2, 5], [2, 5, 10]].map(tableName), ["7-gangen", "2- og 5-gangen", "2-, 5- og 10-gangen"]);
  const [seven] = weekGames({ week: 2, tables: [7], words: [] });
  for (let seed = 1; seed <= 30; seed++) {
    const { qs } = buildRound(seven, 1, seed);
    assert.deepEqual(qs.map((a) => Number(a.q.answer)).sort((a, b) => a - b), [7, 14, 21, 28, 35, 42, 49, 56, 63, 70]);
  }
  const [two] = weekGames({ week: 2, tables: [2, 5], words: [] });
  for (let seed = 1; seed <= 30; seed++) for (const { q } of buildRound(two, 1, seed).qs) {
    const [a, b] = q.prompt.match(/\d+/g)!.map(Number);
    assert.ok(a * b === Number(q.answer) && [a, b].some((x) => x === 2 || x === 5) && a <= 10 && b <= 10, q.prompt);
  }
});

test("the words: each once in a round, shown before they are written, and right only when every letter is", () => {
  const words = ["hjul", "hjem", "hjerte", "Norge", "gjøre"];
  const [g] = weekGames({ week: 2, tables: [], words });
  const { qs } = buildRound(g, 1, 9);
  assert.deepEqual(qs.map((a) => a.q.answer).sort(), [...words].sort(), "five words, five questions");
  for (const { q } of qs) {
    assert.ok(q.kind === "type" && q.look === q.answer);
    assert.ok(!q.prompt.includes(String(q.answer)), "the word is not in the question");
    assert.ok(check(q, String(q.answer)) && !check(q, String(q.answer).slice(1)));
  }
  const many = weekGames({ week: 2, tables: [], words: Array.from({ length: 20 }, (_, i) => `ord${String.fromCharCode(97 + i)}`) })[0];
  const first = buildRound(many, 1, 3), missed = first.qs.slice(0, 2);
  assert.equal(first.qs.length, ROUND);
  assert.ok(missed.every((m) => buildRound(many, 1, 4, missed).qs.some((a) => a.key === m.key)), "what was missed is in the next round");
});
