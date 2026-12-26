import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, roundQuestions } from "./spill/engine.ts";
import { buildRound } from "./spill/round.ts";
import { AREAS, LAND, NEIGHBOURS } from "./verdenLand.ts";
import { PLACES } from "./verdenData.ts";
import { BORDERS_OF, NO_CAPITAL, FINN_LEVELS, LEVEL_WORDS, asked, askedText, finnLandet, helpAfter, judge, type Atlas } from "./finnLandet.ts";

const names: Atlas = { name: (cc) => PLACES[cc]?.nb ?? cc, neighbours: (cc) => ({ no: ["se", "fi", "ru"], de: ["pl", "dk"], th: ["my"] })[cc] ?? [], capital: (cc) => LAND.find((l) => l.cc === cc)?.capital ?? null };
const game = finnLandet(names);

test("the three first levels are the forty, each once", () => {
  assert.deepEqual([...FINN_LEVELS[1], ...FINN_LEVELS[2], ...FINN_LEVELS[3]].sort(), Object.keys(PLACES).sort());
  assert.deepEqual([FINN_LEVELS[1].length, FINN_LEVELS[2].length, FINN_LEVELS[3].length], [12, 12, 16]);
  assert.equal(LEVEL_WORDS.length, game.levels.length);
});

test("a round is eight, none twice, the same from the same seed, and always with an answer", () => {
  for (const level of game.levels) for (let seed = 1; seed < 60; seed++) {
    const qs = roundQuestions(game, level, seed);
    assert.equal(qs.length, 8); assert.equal(new Set(qs.map((q) => q.about)).size, 8);
    assert.deepEqual(qs, roundQuestions(game, level, seed));
    for (const q of qs) {
      const { kind, about, right } = asked(q);
      assert.ok(PLACES[about], about); assert.ok(right.length && right.every((c) => check(q, c)));
      assert.equal(kind === "finn", level < 4); assert.equal(kind === "hovedstad", level === 5);
      if (kind === "flagg") assert.ok(!q.prompt.includes(names.name(about)), "the name is not given away");
    }
  }
});

test("the fourth level asks for flags, and for neighbours in between", () => {
  const kinds = Array.from({ length: 40 }, (_, k) => roundQuestions(game, 4, k)).flat().map((q) => asked(q).kind);
  assert.ok(kinds.filter((k) => k === "nabo").length > 30 && kinds.filter((k) => k === "flagg").length > 180);
  const none = finnLandet({ ...names, neighbours: () => [] });
  assert.ok(Array.from({ length: 20 }, (_, k) => roundQuestions(none, 4, k)).flat().every((q) => asked(q).kind === "flagg"));
});

test("what she missed another day comes back in a round", () => {
  const first = buildRound(game, 2, 11).qs, again = [{ seed: first[3]!.seed, i: first[3]!.i, key: first[3]!.key }];
  const { qs, gone } = buildRound(game, 2, 99, again);
  assert.equal(qs.length, 8); assert.deepEqual(gone, []); assert.ok(qs.some((x) => x.key === first[3]!.key));
});

test("right, wrong, and neither", () => {
  const r = rng(3), find = game.make(1, r), right = asked(find).about;
  assert.equal(judge(find, { cc: right }), "riktig"); assert.equal(judge(find, { cc: "xx" }), "feil");
  assert.equal(judge(find, { cc: null, area_note: "Landene er ikke enige." }), "rolig");
  const next = { kind: "type" as const, prompt: "Finn et land som grenser til Norge", answer: "se", accept: ["fi", "ru"], about: "nabo no" };
  for (const cc of ["se", "fi", "ru"]) assert.equal(judge(next, { cc }), "riktig");
  assert.equal(judge(next, { cc: "no" }), "rolig", "she tapped the country in the question"); assert.equal(judge(next, { cc: "dk" }), "feil");
  assert.equal(judge({ ...next, about: "nabo se", answer: "no", accept: ["fi"] }, { cc: "dk" }), "rolig", "there is a bridge, and Naboveien goes over it");
  assert.equal(askedText(next, names), next.prompt); assert.equal(askedText({ ...next, about: "flagg it" }, names), "Flagget til Italia");
});

test("the areas no two agree about are never asked for", () => {
  const cc = new Set(Object.values(FINN_LEVELS).flat());
  for (const a of AREAS) assert.ok(!a.land.cc || !cc.has(a.land.cc), a.land.name);
  for (const l of LAND) if (l.area_note && l.cc) assert.ok(!cc.has(l.cc), l.name);
});

test("help comes a step at a time, and a step later the second time", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((m) => helpAfter(m, false)), [0, 1, 2, 3, 4, 5, 5]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((m) => helpAfter(m, true)), [0, 1, 1, 2, 3, 4, 5]);
});

test("the countries whose neighbours are asked for have them, both ways", () => {
  const by = new Set(LAND.map((l) => l.cc));
  for (const cc of BORDERS_OF) {
    const ns = NEIGHBOURS[cc] ?? [];
    assert.ok(ns.length, cc);
    for (const n of ns) { assert.ok(by.has(n), `${cc}: ${n} is on the globe`); if (NEIGHBOURS[n]) assert.ok(NEIGHBOURS[n].includes(cc), `${n} has ${cc} too`); }
  }
});

test("the fifth level asks for capitals, each of one country only, and not where two cities share the work", () => {
  const qs = Array.from({ length: 60 }, (_, k) => roundQuestions(game, 5, k)).flat(), cc = new Set(qs.map((q) => asked(q).about));
  assert.equal(cc.size, 37); for (const c of NO_CAPITAL) assert.ok(!cc.has(c), c);
  for (const q of qs) { const city = LAND.find((l) => l.cc === asked(q).about)!.capital!; assert.equal(q.prompt, `Hvilket land har ${city} som hovedstad?`); assert.equal(LAND.filter((l) => l.capital === city).length, 1, city); assert.ok(!q.prompt.includes(names.name(asked(q).about)), q.prompt); }
});
