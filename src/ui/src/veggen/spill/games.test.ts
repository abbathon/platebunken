/**
 * The games' questions (games.ts), made by the hundred at every level and checked: every
 * question is well formed and answerable, and the arithmetic is right when worked out again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, type Question } from "./engine.ts";
import { GAMES, words } from "./games.ts";

const many = (id: string, level: number, n = 300): Question[] => {
  const g = GAMES.find((x) => x.id === id)!;
  const r = rng(level * 1000 + id.length);
  return Array.from({ length: n }, () => g.make(level, r));
};

test("every game, at every level it has, makes well-formed questions its own answer passes", () => {
  for (const g of GAMES) {
    assert.ok(g.levels.length && g.levels.every((l) => l >= 2 && l <= 7), `${g.id} levels`);
    for (const level of g.levels) {
      for (const q of many(g.id, level, 200)) {
        assert.ok(q.prompt.trim(), `${g.id}:${level} has a prompt`);
        if (q.kind === "choose") {
          assert.ok(q.choices.length >= 2 && q.choices.length <= 4, `${g.id}:${level} 2–4 choices: ${q.prompt}`);
          assert.equal(new Set(q.choices).size, q.choices.length, `${g.id}:${level} no choice twice: ${q.choices}`);
          assert.ok(q.answer >= 0 && q.answer < q.choices.length);
          assert.ok(check(q, q.answer));
        } else if (q.kind === "order") {
          assert.ok(q.items.length >= 3, `${g.id}:${level} at least three to order`);
          assert.deepEqual([...q.items].sort(), [...q.answer].sort(), `${g.id}:${level} the answer uses exactly the items`);
          assert.equal(new Set(q.items).size, q.items.length, `${g.id}:${level} items are distinct`);
          assert.notDeepEqual(q.items, q.answer, `${g.id}:${level} never handed over already in order`);
          assert.ok(check(q, q.answer));
        } else {
          assert.ok(q.answer.trim(), `${g.id}:${level} has an answer`);
          assert.ok(check(q, q.answer));
          for (const a of q.accept ?? []) assert.ok(check(q, a));
        }
      }
    }
  }
});

/** Work a printed sum out again: "12 + 7 =", "(3 + 4) · 5 =", "3/4 av 20 er", "25 % av 80 er". */
function solve(prompt: string): number | null {
  const p = prompt.replace(/−/g, "-").replace(/·/g, "*").replace(/:/g, "/").replace(/,/g, ".");
  let m = /^(\d+)\/(\d+) av (\d+) er$/.exec(p);
  if (m) return (Number(m[3]) / Number(m[2])) * Number(m[1]);
  m = /^(\d+) % av (\d+) er$/.exec(p);
  if (m) return (Number(m[1]) / 100) * Number(m[2]);
  m = /^Det dobbelte av (\d+) er$/.exec(p);
  if (m) return Number(m[1]) * 2;
  m = /^Halvparten av (\d+) er$/.exec(p);
  if (m) return Number(m[1]) / 2;
  m = /^([-\d.()+*/ ]+)=$/.exec(p);
  if (m) return Function(`"use strict"; return (${m[1]});`)() as number;
  return null;
}

test("the arithmetic is right at every level, worked out again from what she sees", () => {
  let worked = 0;
  for (const level of [2, 3, 4, 5, 6, 7]) {
    for (const q of many("regn", level)) {
      if (q.kind !== "type") continue;
      const v = solve(q.prompt.trim());
      if (v === null) continue;
      worked++;
      assert.ok(Math.abs(v - Number(q.answer)) < 1e-9, `${q.prompt} ${q.answer} (worked: ${v})`);
    }
  }
  assert.ok(worked > 1000, "most of the sums were checked");
});

test("level 2 stays inside 20, and level 7 knows that multiplication comes first", () => {
  for (const q of many("regn", 2)) if (q.kind === "type") assert.ok(Number(q.answer) >= 0 && Number(q.answer) <= 20, q.prompt);
  const r = rng(3);
  const seven = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "regn")!.make(7, r));
  const mixed = seven.find((q) => /^\d \+ \d · \d =$/.test(q.prompt))!;
  const [a, b, c] = mixed.prompt.match(/\d/g)!.map(Number);
  assert.equal(mixed.kind === "type" && mixed.answer, String(a + b * c));
});

test("the clock in words, as taught", () => {
  assert.equal(words(3, 0), "tre");
  assert.equal(words(3, 15), "kvart over tre");
  assert.equal(words(3, 20), "ti på halv fire");
  assert.equal(words(3, 30), "halv fire");
  assert.equal(words(3, 40), "ti over halv fire");
  assert.equal(words(12, 45), "kvart på ett");
  for (const q of many("klokke", 2)) if (q.kind === "choose") assert.match(q.choices[q.answer], /^(halv )?\p{L}+$/u, "level 2 is whole and half hours");
});

test("time spans add up", () => {
  for (const q of many("klokke", 6)) {
    const m = /^Fra (\d\d):(\d\d) til (\d\d):(\d\d)\./.exec(q.prompt);
    if (!m || q.kind !== "type") continue;
    const span = (Number(m[3]) * 60 + Number(m[4]) - Number(m[1]) * 60 - Number(m[2]) + 1440) % 1440;
    assert.equal(Number(q.answer), span, q.prompt);
  }
});

test("a scrambled word is the answer's own letters, never the answer as written", () => {
  for (const level of [2, 3, 4, 5, 6, 7]) {
    for (const q of many("stav", level, 100)) {
      assert.equal(q.kind, "type");
      if (q.kind !== "type") continue;
      const tiles = [...q.visual!.matchAll(/<span>(.)<\/span>/gu)].map((m) => m[1].toLocaleLowerCase("nb"));
      assert.deepEqual([...tiles].sort(), [...q.answer].sort(), q.answer);
      assert.notEqual(tiles.join(""), q.answer);
    }
  }
});

test("alphabetical order is the dictionary's, with æ, ø and å last", () => {
  for (const q of many("ordbok", 4, 100)) {
    if (q.kind !== "order") continue;
    assert.deepEqual(q.answer, [...q.items].sort((a, b) => a.localeCompare(b, "nb")));
  }
  assert.ok(["ål", "ørn", "and"].sort((a, b) => a.localeCompare(b, "nb")).join() === "and,ørn,ål");
});

test("Norwegian forms that bokmål allows two ways are both right", () => {
  const r = rng(11);
  const qs = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "ordklasse")!.make(5, r));
  const jenta = qs.find((q) => q.kind === "type" && q.answer === "jenta");
  assert.ok(jenta && check(jenta, "jenten") && check(jenta, "Jenta"));
  const r6 = rng(12);
  const vs = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "ordklasse")!.make(6, r6));
  const hoppet = vs.find((q) => q.kind === "type" && q.answer === "hoppet");
  assert.ok(hoppet && check(hoppet, "hoppa") && check(hoppet, "har hoppet"));
});

test("an English sentence is built back to the sentence, whatever words repeat", () => {
  for (const level of [4, 5, 6, 7]) {
    for (const q of many("setning", level, 60)) {
      assert.equal(q.kind, "order");
      if (q.kind !== "order") continue;
      assert.match(q.answer.join(" ").replace(/​/g, ""), /^[A-Z][a-z]* [\w ]+$/);
      assert.notEqual(q.items.join(" "), q.answer.join(" "), "never given already in order");
    }
  }
});
