import { test } from "node:test";
import assert from "node:assert/strict";
import { check, roundQuestions } from "../spill/engine.ts";
import { FYLKER, navn } from "./norgeData.ts";
import { FYLKE_LEVELS, STORE, bomOrd, finnFylket, hjelpEtter, lyser, målet, pilFra } from "./finnFylket.ts";

test("a round is full, asks for each county once, and is the same from the same seed", () => {
  assert.equal(FYLKE_LEVELS.length, finnFylket.levels.length);
  for (const level of finnFylket.levels) for (let seed = 1; seed < 80; seed++) {
    const qs = roundQuestions(finnFylket, level, seed), nr = qs.map(målet);
    assert.equal(qs.length, level === 1 ? 7 : 8); assert.equal(new Set(nr).size, qs.length);
    assert.deepEqual(qs, roundQuestions(finnFylket, level, seed));
    for (const q of qs) { assert.ok(check(q, målet(q))); assert.equal(q.prompt, `Finn ${navn(målet(q))}`); if (level === 1) assert.ok((STORE as readonly string[]).includes(målet(q))); }
  }
});

test("only the right number is right", () => {
  const qs = Array.from({ length: 30 }, (_, k) => roundQuestions(finnFylket, 2, k)).flat();
  for (const q of qs) assert.deepEqual(FYLKER.filter((f) => check(q, f.nr)).map((f) => f.nr), [målet(q)]);
  assert.equal(new Set(qs.map(målet)).size, 15, "all fifteen come");
});

test("a miss says which it was, and where to go", () => {
  assert.deepEqual(bomOrd("33", "40", "sørvest", 0), { is: "Det er Buskerud.", far: "Telemark ligger rett ved siden av, mot sørvest." });
  assert.equal(bomOrd("32", "39", "sørvest", 2).far, "Vestfold ligger mot sørvest, mindre enn 50\u00a0km unna.", "two that nearly touch");
  assert.equal(bomOrd("55", "42", "sør", 1180).far, "Agder ligger mot sør, omtrent 1200\u00a0km unna.");
});

test("the help comes a step at a time, later the second time, and what glows is never only the answer", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => hjelpEtter(n, false)), [0, 1, 2, 3, 4, 4]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => hjelpEtter(n, true)), [0, 1, 1, 2, 3, 4]);
  for (const f of FYLKER) { const l = lyser(f.nr); assert.ok(l.includes(f.nr) && l.length >= 3 && l.length < 10, f.names[0]); assert.notEqual(pilFra(null, f.nr), f.nr); }
  assert.equal(pilFra("46", "03"), "46");
});
