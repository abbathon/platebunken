/** The week's shelf, from the parent's button to her page, with their sites played by made-up answers. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { openStore } from "../store/db.ts";
import { createProfile } from "../store/profiles.ts";
import { hasGame, putShelf, shelfOf, weekNow } from "../store/hylle.ts";
import { setNewGame } from "../store/newGames.ts";
import { confirmWeek, mondayOf } from "../store/ukas.ts";
import { betydninger, erId, finnArtikler, lesArtikkel, linjer } from "./oppslag.ts";
import { handleHylle } from "./hylleRoutes.ts";
import { gaateFor } from "../ukeplan/gaater.ts";

const SIS = "child_b";
const fresh = () => { const db = openStore(":memory:"); createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true }); return db; };
const asked: string[] = [];
/** Their sites, with texts of our own. */
const site = (pages: Record<string, unknown>) => (async (u: string | URL | Request) => {
  const url = decodeURIComponent(String(u)); asked.push(url);
  const hit = Object.entries(pages).find(([k]) => url.includes(k));
  return new Response(hit ? JSON.stringify(hit[1]) : "borte", { status: hit ? 200 : 404 });
}) as typeof fetch;
const SNØ = { title: "snø", license_name: "begrenset", language: "nb", authors: [{ full_name: "Forfatter En" }],
  xhtml_body: `<div><p>Snø er <a href="https://x.example/is">is</a> i små krystaller &amp; luft.</p><script>alert(1)</script><h2>Slik blir den til</h2><ul><li>Det er <em>kaldt</em></li></ul><table><tr><td><p>tall</p></td></tr></table><p onclick="x()">Den faller.</p></div>` };

test("their markup becomes plain lines: no links, no scripts, no tables", () => {
  assert.deepEqual(linjer(SNØ.xhtml_body), ["Snø er is i små krystaller & luft.", "# Slik blir den til", "• Det er kaldt", "Den faller."]);
  assert.deepEqual(linjer("<p>&lt;b&gt; &#8211; &#x41; &#0; &ukjent;</p>"), ["<b> – A &ukjent;"]);
});

test("an article: only from an address of theirs, with who wrote it", async () => {
  for (const bad of ["../x", "a/b", "https://x", "", "a?b", "x..y", 7, null]) assert.equal(erId(bad), false, String(bad));
  assert.equal(await lesArtikkel("../../etc", site({})), null);
  const a = await lesArtikkel("snø", site({ "lille.snl.no/snø.json": SNØ }));
  assert.deepEqual([a!.tittel, a!.av, a!.lisens, a!.nynorsk], ["Snø", ["Forfatter En"], "begrenset", false]);
  assert.equal(await lesArtikkel("finnes_ikke", site({})), null);
});

test("a search keeps to the little encyclopedia, and says which hits are doubtful", async () => {
  const hit = (permalink: string, encyclopedia_id: number, rank: number) => ({ permalink, headword: permalink, encyclopedia_id, rank, first_sentences: "En <b>setning</b>." });
  const r = await finnArtikler("vinter", site({ "api/v1/search": [hit("vinter", 1, 900), hit("vinter", 8, 500), hit("h%C3%B8st", 8, 25)] }));
  assert.deepEqual(r.map((x) => [x.id, x.start, x.usikker]), [["vinter", "En setning.", false], ["høst", "En setning.", true]]);
  assert.deepEqual(await finnArtikler(" ", site({})), []);
});

test("what a word means: the noun first, short forms written out, bare references left out", async () => {
  const def = (content: string, items: unknown[] = []) => ({ definitions: [{ type_: "definition", elements: [{ type_: "explanation", content, items }] }] });
  const get = site({
    "api/articles": { articles: { bm: [1, 2, 3] } }, "concepts.json": { concepts: { e_l: { expansion: "eller lignende" } } },
    "article/1.json": { lemmas: [{ paradigm_info: [{ tags: ["VERB"] }] }], body: def("true med knyttneven") },
    "article/2.json": { lemmas: [{ paradigm_info: [{ tags: ["NOUN"] }] }], body: def("lite hus $ på fjellet", [{ type_: "entity", id: "e_l" }]) },
    "article/3.json": { lemmas: [], body: def("$", [{ type_: "article_ref", lemmas: [{ lemma: "hus" }] }]) },
  });
  assert.deepEqual(await betydninger("hytte", get), ["Lite hus eller lignende på fjellet", "True med knyttneven"]);
  assert.deepEqual(await betydninger("xyz", site({})), []);
});

const artikkel = (id: string) => ({ id, tittel: id, tekst: ["En linje."], av: ["A"], lisens: "fri", url: `https://lille.snl.no/${id}`, nynorsk: false });
const wed = new Date(2027, 0, 6, 15), monday = mondayOf(wed);

test("a word's suggestions: our own riddle first, then the dictionary; and the riddle alone when they have nothing", async () => {
  let sagt: { meanings?: Record<string, string[]> } = {};
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ words: ["hytte", "Katt", "xyz"] }))]), { headers: {} }) as unknown as IncomingMessage;
  const res = { writeHead: () => res, setHeader: () => res, end: (t: string) => { sagt = JSON.parse(t); } } as unknown as ServerResponse;
  await handleHylle({ db: fresh(), req, res, route: "/api/review/hylle/ord", method: "POST", profileId: SIS, get: site({}) });
  assert.deepEqual(sagt.meanings, { hytte: [gaateFor("hytte")], Katt: ["Et dyr som sier mjau"], xyz: [] });
});

test("nothing is on her page before the parent has put it there, and only that week", () => {
  const db = fresh();
  assert.equal(weekNow(db, SIS, wed), null);
  assert.deepEqual(putShelf(db, SIS, monday, { articles: [artikkel("snø")], games: ["klokke"], meanings: {} }, wed), { ok: true });
  assert.deepEqual(weekNow(db, SIS, wed), { week: 1, tables: [], words: [], articles: [{ id: "snø", tittel: "snø", tekst: ["En linje."], av: ["A"] }], games: ["klokke"], meanings: {} });
  assert.equal(weekNow(db, SIS, new Date(2027, 0, 11, 8)), null, "the week after");
  putShelf(db, SIS, monday, { articles: [], games: [], meanings: {} }, wed);
  assert.equal(shelfOf(db, SIS, monday), null); assert.equal(weekNow(db, SIS, wed), null);
});

test("meanings follow the confirmed words, and practice alone is as it was", () => {
  const db = fresh();
  confirmWeek(db, SIS, { monday, tables: [], words: ["snø", "ski"] }, wed);
  assert.deepEqual(weekNow(db, SIS, wed), { week: 1, tables: [], words: ["snø", "ski"] });
  putShelf(db, SIS, monday, { articles: [], games: [], meanings: { snø: " Frosset  vann ", gammel: "Ikke ny" } }, wed);
  assert.deepEqual(weekNow(db, SIS, wed)!.meanings, { snø: "Frosset vann" }, "a word that is no longer on the list has none");
});

test("few things, this week or the next, and only games she has", () => {
  const db = fresh(), s = { articles: [], games: [] as string[], meanings: {} };
  assert.equal(putShelf(db, SIS, "2027-01-18", { ...s, games: ["klokke"] }, wed).ok, false);
  assert.equal(putShelf(db, SIS, "2027-01-11", { ...s, games: ["klokke"] }, wed).ok, true);
  assert.equal(putShelf(db, SIS, monday, { ...s, articles: ["a", "b", "c", "d"].map(artikkel) }, wed).ok, false);
  assert.equal(putShelf(db, SIS, monday, { ...s, meanings: { ski: "x".repeat(161) } }, wed).ok, false);
  assert.equal(hasGame(db, SIS, "glasset"), false); assert.equal(putShelf(db, SIS, monday, { ...s, games: ["glasset"] }, wed).ok, false);
  setNewGame(db, SIS, "glasset", true);
  assert.equal(putShelf(db, SIS, monday, { ...s, games: ["glasset"] }, wed).ok, true);
  setNewGame(db, SIS, "glasset", false);
  assert.equal(weekNow(db, SIS, wed), null, "turned off again, it is gone from the shelf too");
});
