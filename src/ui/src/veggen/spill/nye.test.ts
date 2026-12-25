/** The new games: each has a switch in /admin, and none takes another's name. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "./games.ts";
import { NYE } from "./nye.ts";
import { check, ROUND, roundQuestions, sizeOf, type Board } from "./engine.ts";
import { buildRound } from "./round.ts";
import { NEW_GAMES } from "../../../../store/newGames.ts";
import { nextStar } from "../../../../store/stars.ts";

test("every new game has a switch with the same name, and an id of its own", () => {
  for (const g of NYE) {
    assert.equal(NEW_GAMES.find((n) => n.id === g.id)?.name, g.name, g.id);
    assert.ok(!GAMES.some((o) => o.id === g.id), g.id);
    if (g.board) for (const level of g.levels) assert.ok(sizeOf(g, level) < ROUND, `${g.id}: a board takes longer than a sum, so its round is shorter`);
  }
});

test("every switch in /admin has something behind it", () => {
  // "kloden" is the countries in Verden rundt (verden.ts), not a game in this room.
  assert.deepEqual(NEW_GAMES.map((g) => g.id).filter((id) => id !== "kloden").sort(), NYE.map((g) => g.id).sort());
});

test("a round of a new game is full, its own answers pass, and the same seed gives it again", () => {
  for (const g of NYE) {
    if (g.room) continue;
    for (const level of g.levels) for (const seed of [1, 77, 4021]) {
      const qs = roundQuestions(g, level, seed);
      assert.equal(qs.length, sizeOf(g, level), `${g.id}:${level}`);
      for (const q of qs) assert.ok(check(q, q.answer), `${g.id}:${level} ${q.prompt}`);
      assert.deepEqual(roundQuestions(g, level, seed), qs);
    }
  }
});

test("a short round takes back fewer from another day, and says what the next star takes in its own number", () => {
  const four = { id: "x", subject: "matte" as const, name: "x", about: "x", levels: [1], size: 4, board: () => ({ key: () => false }) as Board,
    make: (_: number, r: { int(a: number, b: number): number }) => { const n = r.int(1, 1e6); return { kind: "board" as const, prompt: "?", answer: String(n), data: n }; } };
  const old = [5, 6, 7].map((seed) => { const { qs } = buildRound(four, 1, seed); return { seed, i: 0, key: qs[0].key }; });
  const { qs } = buildRound(four, 1, 99, old);
  assert.equal(qs.length, 4);
  assert.equal(qs.filter((q) => old.some((o) => o.key === q.key)).length, 1);
  assert.equal(nextStar({ stars: 1, nine: null }, 4), "Neste stjerne: alle 4 riktige på første forsøk.");
  assert.equal(nextStar({ stars: 1, nine: null }), "Neste stjerne: 8 av 10 riktige på første forsøk.");
});
