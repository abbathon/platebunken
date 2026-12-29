/** «Hør landet»: the choices are fair, the right one is always among them, and every song on the list can be asked about. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SONGS } from "../../../server/horLandet.ts";
import { HØR_LEVELS, MINST, hørLandet, landene, nokSanger, sangene, valgene, type Sang } from "./horLandet.ts";
import { asked, judge } from "./finnLandet.ts";
import { check, gist, roundQuestions } from "./spill/engine.ts";
import { buildRound } from "./spill/round.ts";
import { LAND } from "./verdenLand.ts";

const BY = new Map(LAND.filter((l) => l.cc).map((l) => [l.cc!, l])), navn = (cc: string) => BY.get(cc)!.name;
const alle = SONGS.map((x) => ({ ...x, uri: x.track, album: {} })) as unknown as Sang[];

test("every song is from a country of its own on the globe, and none is there twice", () => {
  for (const x of SONGS) { const l = BY.get(x.cc); assert.ok(l && !l.area_note, x.title); }
  assert.equal(new Set(SONGS.map((x) => x.track)).size, SONGS.length);
  assert.ok(landene(alle).length >= 2 * MINST);
});

test("a clue never says the country, its people or its capital, and both lines are sentences", () => {
  for (const x of SONGS) {
    const l = BY.get(x.cc)!;
    for (const t of [x.spor, x.om]) assert.match(t, /^[\p{Lu}«'].*[.»]$/u, `${x.title}: ${t}`);
    assert.ok(!x.spor.toLowerCase().split(/[^\p{L}-]+/u).includes(l.name.toLowerCase()), x.spor); // «islandsk» is a language, and a fair clue
    if (l.capital) assert.ok(!x.spor.includes(l.capital), x.spor);
  }
});

test("a country has one sort of music, or the choices could not be told apart", () => {
  for (const cc of landene(alle)) assert.equal(new Set(alle.filter((x) => x.cc === cc).map((x) => x.slekt)).size, 1, cc);
});

test("the choices: four or six, the right one with them, no two that sound alike, and the same ones each time", () => {
  for (const cc of landene(alle)) for (const [level, n] of [[1, 4], [2, 6]] as const) for (let seed = 0; seed < 40; seed++) {
    const v = valgene(alle, cc, level, seed, navn)!;
    assert.equal(v.length, n); assert.ok(v.includes(cc));
    assert.equal(new Set(v.map((c) => alle.find((x) => x.cc === c)!.slekt)).size, n, v.join());
    assert.deepEqual(v, valgene(alle, cc, level, seed, navn));
  }
  assert.equal(valgene(alle, "pt", 3, 1, navn), null, "the whole globe");
});

test("the right one stands in every place about as often", () => {
  const at = [0, 0, 0, 0];
  for (const cc of landene(alle)) for (let seed = 0; seed < 100; seed++) at[valgene(alle, cc, 1, seed, navn)!.indexOf(cc)]!++;
  for (const n of at) assert.ok(n > at.reduce((a, b) => a + b) / 8, at.join());
});

test("a round: five different countries, the answer passes, another does not, and a missed one comes back", () => {
  const g = hørLandet(alle);
  assert.equal(g.levels.length, HØR_LEVELS.length);
  for (const level of g.levels) for (let seed = 1; seed < 60; seed++) {
    const qs = roundQuestions(g, level, seed);
    assert.equal(qs.length, 5); assert.equal(new Set(qs.map(gist)).size, 5);
    for (const q of qs) {
      const { kind, about } = asked(q);
      assert.equal(kind, "hør"); assert.ok(check(q, about));
      assert.equal(judge(q, BY.get(about)!), "riktig"); assert.equal(judge(q, BY.get(about === "jp" ? "no" : "jp")!), "feil");
      assert.ok(!q.prompt.includes(navn(about)));
    }
  }
  const { qs } = buildRound(g, 1, 5), m = { seed: 5, i: 2, key: qs[2]!.key };
  assert.ok(buildRound(g, 1, 99, [m]).qs.some((a) => a.key === m.key));
  // The list has changed since: she is asked something else, and the old one is forgotten.
  assert.deepEqual(buildRound(hørLandet(alle.filter((x) => x.cc !== qs[2]!.key && x.cc !== asked(qs[2]!.q).about)), 1, 99, [m]).gone, [m.key]);
});

test("a country's songs: all of them, and only its own", () => {
  assert.deepEqual(sangene(alle, "jp", 3).map((x) => x.cc), ["jp", "jp", "jp"]);
  assert.ok(new Set(Array.from({ length: 30 }, (_, i) => sangene(alle, "jp", i)[0]!.title)).size > 1);
  assert.equal(nokSanger(alle), true); assert.equal(nokSanger(alle.filter((x) => x.slekt === "norden")), false); assert.equal(nokSanger([]), false);
});
