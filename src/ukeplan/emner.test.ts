import { test } from "node:test";
import assert from "node:assert/strict";
import { EMNER, SPILLNAVN, emnerI } from "./emner.ts";
import { GAMES } from "../ui/src/veggen/spill/games.ts";
import { NYE } from "../ui/src/veggen/spill/nye.ts";
import { erId } from "../server/oppslag.ts";

const navn = (text: string, subject = "Fag") => emnerI([{ subject, text }]).map((f) => f.navn);

test("every game in the table is one she can have, by the name on its card, and every article has an address", () => {
  const spill = new Map([...GAMES, ...NYE].map((g) => [g.id, g.name]));
  for (const [id, n] of Object.entries(SPILLNAVN)) assert.equal(spill.get(id), n, id);
  for (const e of EMNER) {
    assert.ok(e.artikkel || e.spill?.length, `${e.navn} leads somewhere`);
    if (e.artikkel) assert.ok(erId(e.artikkel), e.artikkel);
    // "kloden" is the globe's countries: a switch of its own, not a card in this room, so it is never offered here.
    for (const g of e.spill ?? []) assert.ok(g in SPILLNAVN || g === "kloden", `${e.navn}: ${g}`);
  }
  assert.equal(new Set(EMNER.map((e) => e.navn)).size, EMNER.length);
});

test("lines as they stand in school plans find their topic", () => {
  for (const [linje, emne] of [["Vi jobber med vikingtida.", "Vikingtiden"], ["Dobbel konsonant", "Rettskriving"], ["Jeg kan klokka: kvart på og kvart over", "Klokka"], ["Vannets kretsløp", "Vann"], ["My family", "Engelske ord"],
    ["Samenes nasjonaldag 6. februar", "Samenes nasjonaldag"], ["Lengde og vekt", "Måling"], ["Vi leser om planetene", "Planetene"], ["Substantiv i entall og flertall", "Ordklasser"], ["Turn i gymsalen, ta med gymtøy", "Turn"]]) assert.ok(navn(linje).includes(emne), `${linje} → ${navn(linje)}`);
});

test("a word inside another word, or meant otherwise, finds nothing", () => {
  assert.deepEqual(navn("Husk gymtøy og matpakke. Vår klasse skal på tur."), []);
  assert.deepEqual(navn("Ta med revet papir til veven"), []);
});

test("a topic comes once, with the line that named it, and the plan's own subject", () => {
  const f = emnerI([{ subject: "Naturfag", text: "Snø og is. Vi måler snøen." }, { subject: "Norsk", text: "Dikt om snø" }]);
  assert.deepEqual(f.map((x) => [x.navn, x.fag]), [["Snø", "Naturfag"], ["Dikt", "Norsk"]]);
  assert.equal(f[0].linje, "Snø og is.");
});
