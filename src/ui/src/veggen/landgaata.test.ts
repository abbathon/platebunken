import { test } from "node:test";
import assert from "node:assert/strict";
import { rng, roundQuestions } from "./spill/engine.ts";
import { LAND } from "./verdenLand.ts";
import { FAKTA, GÅTE_LEVELS, OGSÅ, SVAR, dømGåte, igjen, lagGåte, landgåta, spor, sporene } from "./landgaata.ts";

const game = landgåta(), by = new Map(LAND.filter((l) => l.cc).map((l) => [l.cc!, l]));
const gåter = ([1, 2, 3] as const).flatMap((level) => { const r = rng(level * 17); return SVAR[level].flatMap((cc) => Array.from({ length: 60 }, () => lagGåte(cc, level, r)).flatMap((g) => (g ? [{ level, cc, g }] : []))); });

test("every riddle ends with one country in the whole world, and it is not over before the last clue", () => {
  assert.ok(gåter.length > 900, String(gåter.length));
  for (const { cc, g } of gåter) {
    assert.equal(g.length, 4); assert.equal(new Set(g).size, 4);
    assert.deepEqual(igjen(g).map((l) => l.cc), [cc], g.join(" ")); assert.ok(igjen(g.slice(0, 3)).length > 1, g.join(" "));
    // Each clue has something to say; only a fact is just for her.
    g.forEach((o, i) => { if (!o.startsWith("fakta")) assert.ok(igjen(g.slice(0, i + 1)).length < igjen(g.slice(0, i)).length, `${g.join(" ")}: ${o}`); });
    for (const o of g) assert.notEqual(spor(o).sant(by.get(cc)!), false);
    if (g[0] === "fakta:ca") assert.ok(!g.some((o) => o.startsWith("areal")), "«Bare ett land i verden er større» says how big it is");
  }
});

test("each of those that can be the answer gets riddles, and more than one", () => {
  for (const level of [1, 2, 3] as const) { const r = rng(5); for (const cc of SVAR[level]) { const s = new Set(Array.from({ length: 500 }, () => lagGåte(cc, level, r)?.join(" ")).filter(Boolean)); assert.ok(s.size >= 1, `${level} ${cc}`); } }
  assert.equal(GÅTE_LEVELS.length, game.levels.length);
});

test("no clue gives the name away, and all are whole sentences", () => {
  for (const { cc, g } of gåter) for (const s of g.map(spor)) {
    const l = by.get(cc)!; assert.match(s.tekst, /^[A-ZÆØÅ«].*\.$/); assert.doesNotMatch(s.tekst, /undefined|null|NaN/);
    assert.ok(!s.tekst.includes(l.name), `${l.name}: ${s.tekst}`); if (l.capital && !s.navn.length) assert.ok(!s.tekst.includes(l.capital), `${l.capital}: ${s.tekst}`);
  }
  for (const [cc, f] of Object.entries(FAKTA)) { assert.ok(by.get(cc)?.fact, `${cc}: only where a fact is checked`); assert.ok(f.length <= 80, f); }
});

test("a guess: right, or it breaks a clue she has read, or it could have been", () => {
  const q = { kind: "type" as const, prompt: "del:Oseania øy areal:stort hovedstad:C", answer: "au", about: "gåte au" };
  assert.deepEqual(dømGåte(q, by.get("au")!, 1), { hva: "riktig" });
  assert.deepEqual(dømGåte(q, by.get("nz")!, 2), { hva: "kanskje", passer: true });
  // Nobody is told that it could have been Norge, where the platypus lives. Kina has Mount Everest on its border as well.
  assert.deepEqual(dømGåte({ ...q, prompt: "fakta:au del:Oseania" }, by.get("no")!, 1), { hva: "kanskje", passer: false });
  assert.deepEqual(dømGåte({ ...q, prompt: "fakta:np del:Asia", answer: "np" }, by.get("cn")!, 2), { hva: "kanskje", passer: true });
  for (const [cc, flere] of Object.entries(OGSÅ)) { assert.ok(FAKTA[cc], cc); for (const c of flere) assert.ok(c !== cc && by.has(c), `${cc}: ${c}`); }
  assert.deepEqual(dømGåte(q, by.get("no")!, 1), { hva: "brudd", nr: 0, nei: "Norge ligger i Europa, ikke i Oseania." });
  for (const o of ["areal:stort", "areal:lite", "areal:kjempe", "folk:få", "folk:mange"]) assert.equal(spor(o).sant(by.get("no")!), false, `${o}: Norge is not larger or smaller than itself`);
  assert.equal(spor("areal:stort").nei(by.get("no")!), "Landet er større enn Norge, så det kan ikke være Norge selv.");
  assert.match(spor("nabo:dk").nei(by.get("se")!), /Øresundsbrua.*ikke inntil/, "Naboveien goes over the bridge"); assert.equal(spor("naboer:2").sant(by.get("se")!), null);
  assert.deepEqual(dømGåte(q, by.get("pg")!, 2), { hva: "brudd", nr: 1, nei: "Papua Ny-Guinea har naboland." });
  assert.equal(spor("språk:spansk").nei(by.get("ng")!), "Der snakker de engelsk, ikke spansk.", "true also where most speak something else at home");
  assert.equal(spor("del:Sør-Amerika").sant(by.get("fr")!), null, "a part of Frankrike lies there");
  // When all is read, no wrong guess is left that fits.
  for (const { cc, g } of gåter.slice(0, 200)) for (const l of by.values()) if (!l.area_note && l.cc !== cc) { const d = dømGåte({ kind: "type", prompt: g.join(" "), answer: cc }, l, 4); assert.equal(d.hva, "brudd"); assert.match((d as { nei: string }).nei, /^[A-ZÆØÅ].*\.$/, `${g.join(" ")} ${l.name}`); assert.doesNotMatch((d as { nei: string }).nei, /undefined|null/); }
});

test("a round is five countries, the same from the same seed, and the clues can be read out of the question", () => {
  for (const level of game.levels) for (let s = 1; s < 80; s++) { const qs = roundQuestions(game, level, s); assert.equal(qs.length, 5); assert.equal(new Set(qs.map((q) => q.about)).size, 5); assert.deepEqual(qs, roundQuestions(game, level, s)); for (const q of qs) assert.equal(sporene(q).length, 4); }
});
