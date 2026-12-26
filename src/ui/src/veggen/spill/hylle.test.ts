import { test } from "node:test";
import assert from "node:assert/strict";
import { minutter, sideHtml } from "./hylle.ts";
import { meaningFor, weekGames } from "./ukas.ts";
import { rng } from "./engine.ts";
import { harBilde, ukebilde } from "./ukebilder.ts";
import { NYE } from "./nye.ts";
import { SPILLNAVN } from "../../../../ukeplan/emner.ts";

const side = { id: "snø", tittel: "Snø", tekst: ["Snø er <b>is</b>.", "# Slik", "• En", "• To", "Slutt."], av: ["Forfatter En"] };

test("a page is written as plain text, with its lists closed and who wrote it", () => {
  const h = sideHtml(side);
  assert.ok(h.includes("<p>Snø er &lt;b&gt;is&lt;/b&gt;.</p>") && h.includes("<ul><li>En</li><li>To</li></ul>".replace(/></g, "><")) && h.includes("Skrevet av Forfatter En."));
  assert.equal((h.match(/<ul>/g) ?? []).length, (h.match(/<\/ul>/g) ?? []).length);
  assert.ok(sideHtml({ ...side, tekst: ["• Bare"] }).includes("<ul><li>Bare</li></ul>"));
  assert.equal(minutter(["ord"]), 1); assert.equal(minutter([Array(270).fill("ord").join(" ")]), 3);
});

test("the week: practice first, then pages; and a page has no rounds", () => {
  const w = weekGames({ week: 1, tables: [3], words: ["hytte"], articles: [side], games: ["klokke"], meanings: {} });
  assert.deepEqual(w.map((g) => g.id), ["ukas-gange", "ukas-ord", "side-snø"]);
  assert.ok(w[2].room && !w[2].week); assert.equal(w[2].about, "Les · 1 minutt");
});

test("what the word means is a hint while she writes it, unless it gives the word away", () => {
  const u = { week: 1, tables: [], words: ["hytte", "skøyter"], meanings: { hytte: "Lite hus på fjellet", skøyter: "Gå på skøyter på isen" } };
  assert.equal(meaningFor(u, "hytte"), "Lite hus på fjellet"); assert.equal(meaningFor(u, "skøyter"), undefined);
  const q = weekGames({ ...u, words: ["hytte"] })[0].make(1, rng(1));
  assert.ok(q.kind === "type" && q.hint === "Lite hus på fjellet" && q.answer === "hytte");
});

test("everything that can stand on the shelf has a picture of its own", () => {
  for (const id of [...Object.keys(SPILLNAVN), ...NYE.map((g) => g.id), "ukas-gange", "ukas-ord", "side"]) assert.ok(harBilde(id), id);
  assert.equal(ukebilde("side-snø"), ukebilde("side")); assert.ok(!/undefined|NaN/.test(ukebilde("maal") + ukebilde("kalender") + ukebilde("perlesudoku")));
});
