import { test } from "node:test";
import assert from "node:assert/strict";
import { roundQuestions } from "./spill/engine.ts";
import { countryName } from "./verdenData.ts";
import { LAND, NEIGHBOURS } from "./verdenLand.ts";
import { TURER, VEI_LEVELS, avstander, gå, korteste, naboveien, turen, veiMellom, videre } from "./naboveien.ts";

const navn = (cc: string) => LAND.find((l) => l.cc === cc)?.name ?? countryName(cc), game = naboveien(navn);

test("the way to Italia is the one people drive, over the bridge", () => {
  assert.deepEqual(korteste("no", "it"), ["no", "se", "dk", "de", "at", "it"]);
  assert.equal(korteste("gb", "es")!.join(" "), "gb fr es"); assert.match(veiMellom("se", "dk")!, /Øresundsbrua/); assert.equal(veiMellom("no", "se"), null);
  assert.equal(korteste("no", "au"), null, "nobody walks to Australia");
  assert.equal(korteste("tz", "bw")!.join(" "), "tz zm bw", "Zambia and Botswana meet at Kazungula");
});

test("every step of a shortest way is a border or one of the two roads, and there is no shorter", () => {
  for (const level of game.levels) for (const t of TURER(level)) {
    const vei = korteste(t.fra, t.til)!;
    assert.equal(vei[0], t.fra); assert.equal(vei.at(-1), t.til); assert.equal(vei.length - 1, avstander(t.til).get(t.fra));
    vei.slice(1).forEach((b, i) => assert.ok(NEIGHBOURS[vei[i]!]!.includes(b) || veiMellom(vei[i]!, b), `${vei[i]}–${b}`));
    for (const cc of ["ru", "by", "ua", "sy", "sd", "ly", "af", "mm"]) assert.ok(!vei.includes(cc), `${t.fra}–${t.til} is not sent through ${cc}`);
  }
});

test("there are many journeys on each level, as long as they should be, and half of the long ones begin in Norge", () => {
  assert.equal(VEI_LEVELS.length, game.levels.length); const lengde = [[2, 3], [4, 7], [3, 6]];
  for (const level of game.levels) { assert.ok(TURER(level).length >= 60, `${level}: ${TURER(level).length}`); for (const t of TURER(level)) { const n = avstander(t.til).get(t.fra)!; assert.ok(n >= lengde[level - 1]![0]! && n <= lengde[level - 1]![1]!); } }
  const fra = Array.from({ length: 80 }, (_, s) => roundQuestions(game, 2, s)).flat().filter((q) => turen(q).fra === "no").length; assert.ok(fra > 80 && fra < 180, String(fra));
});

test("a round is three different journeys, the same from the same seed", () => {
  for (const level of game.levels) for (let s = 1; s < 60; s++) { const qs = roundQuestions(game, level, s); assert.equal(qs.length, 3); assert.equal(new Set(qs.map((q) => q.about)).size, 3); assert.deepEqual(qs, roundQuestions(game, level, s)); for (const q of qs) assert.match(q.prompt, /^Reis fra \S.* til \S/); }
});

test("a tap goes over a border, one step back, or nowhere", () => {
  assert.deepEqual(gå(["no"], "se"), { vei: ["no", "se"], hva: "fram" }); assert.deepEqual(gå(["no", "se"], "no"), { vei: ["no"], hva: "tilbake" });
  assert.equal(gå(["no", "se"], "dk").hva, "fram"); assert.equal(gå(["no"], "dk").hva, "ikke"); assert.equal(gå(["no"], "no").hva, "her");
  // Round about is allowed: back to a country she has been in, but not the last one.
  assert.equal(gå(["de", "at", "ch"], "de").hva, "fram");
  for (const cc of Object.keys(NEIGHBOURS)) for (const n of videre(cc)) assert.ok(videre(n).includes(cc), `${cc}–${n} both ways`);
});
