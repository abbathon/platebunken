/** Kryssord: the questions, the deck she is dealt from, what is kept, the week's own, and what the page says. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, roundQuestions } from "./engine.ts";
import { buildRound } from "./round.ts";
import { BILDER, ferdigLinje, kryssord, lengde, nestenLinje, NIVÅ, ordene, passerUka, ukasKryss, type Data } from "./kryssord.ts";
import { PLASSER, bokstaver, krangler, type Ord } from "./kryssordlegg.ts";
import { weekGames, type Ukas } from "./ukas.ts";
import { GAATER, gaateFor } from "../../../../ukeplan/gaater.ts";

/** A browser's memory, for as long as `f` runs. */
function medMinne(f: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  try { f(store); } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete (globalThis as { localStorage?: unknown }).localStorage; }
}
const NØKKEL = "veggen.spill.kryssord.";
const spm = (nivå: number, seed: number) => { const q = roundQuestions(kryssord, nivå, seed)[0]; assert.ok(q.kind === "board"); return { q, d: q.data as Data }; };

test("the riddles: every one can be a clue, and none has its own word in it", () => {
  const alle = Object.values(GAATER).flat();
  assert.equal(new Set(alle.map(([ord]) => ord)).size, alle.length, "a word has one riddle");
  for (const [ord, hint] of alle) {
    assert.ok(!krangler({ ord, hint: "" }, { ord: "-", hint }), `${ord}: ${hint}`);
    assert.ok(hint.length <= 60 && bokstaver(ord).length === [...ord].length, ord);
    assert.equal(gaateFor(` ${ord.toUpperCase()} `), hint);
  }
  assert.equal(gaateFor("xyz"), undefined);
});

test("a round is one board, its answer passes, and a board with letters missing or mostly given does not", () => {
  for (const nivå of kryssord.levels) for (const seed of [0, 1, 40, 4021]) {
    const { q, d } = spm(nivå, seed);
    assert.equal(d.k.ord.length, NIVÅ[nivå].n);
    assert.match(q.answer, /^[.A-ZÆØÅ]+$/);
    assert.equal(q.answer.length, d.k.w * d.k.h);
    assert.ok(check(q, q.answer) && !check(q, q.answer.toLowerCase()) && !check(q, q.answer.replace(/[A-ZÆØÅ]/, "_")));
    assert.ok(!d.k.ord.some((o) => q.prompt.includes(o.ord)), "the parent's list does not give a word away");
  }
});

test("pictures: one of every word we say we have, at most two on a board, and always of the word", () => {
  for (const [ord, f] of Object.entries(BILDER)) { assert.ok(gaateFor(ord), ord); assert.ok(f().startsWith("<svg") && !/undefined|NaN/.test(f()), ord); }
  let med = 0;
  for (let seed = 0; seed < 12; seed++) { const { d } = spm(1, seed); assert.ok(d.bilde.length <= 2); for (const n of d.bilde) assert.ok(d.k.ord[n].ord in BILDER); med += d.bilde.length; }
  assert.ok(med > 4, `${med} pictures in a deck`);
});

test("she is dealt one board after the other from a deck, then a new deck; the one she left comes first", () => medMinne((store) => {
  const { brett } = NIVÅ[2], ny = 7 * PLASSER + 5, sett: string[] = [];
  for (let i = 0; i < brett; i++) {
    const seed = kryssord.seed!(2, i ? 999 : ny);
    assert.equal(seed, 7 * PLASSER + i);
    sett.push(...spm(2, seed).d.k.ord.map((o) => o.ord));
  }
  assert.equal(new Set(sett).size, brett * NIVÅ[2].n, "no word twice");
  assert.equal(kryssord.seed!(2, 11 * PLASSER + 3), 11 * PLASSER, "a new deck");
  assert.equal(kryssord.seed!(1, 64), 64, "each level has its own");
  store.set(`${NØKKEL}2`, JSON.stringify({ seed: 230, svar: "x", tekst: "x" }));
  assert.equal(kryssord.seed!(2, 5), 230);
  assert.equal(store.get(`${NØKKEL}sist.2`), String(11 * PLASSER), "and the deck waits");
  for (const galt of ["", "null", "{", '{"seed":"a"}', '{"seed":1}']) { store.set(`${NØKKEL}2`, galt); assert.equal(kryssord.seed!(2, 5), 11 * PLASSER + 1, galt); store.set(`${NØKKEL}sist.2`, String(11 * PLASSER)); }
  store.set(`${NØKKEL}sist.2`, "tull");
  assert.equal(kryssord.seed!(2, 5), 0);
}));

const uka = (words: string[], meanings: Record<string, string> = {}): Ukas => ({ week: 3, tables: [], words, meanings });
const kryss = (u: Ukas, on = ["kryssord"]) => weekGames(u, on).find((g) => g.id === "ukas-kryss");

test("Ukas kryssord: only when Kryssord is on, and only when three words have a clue", () => {
  const u = uka(["hytte", "katt", "vott", "skøyter"]);
  assert.ok(kryss(u));
  assert.equal(kryss(u, []), undefined);
  assert.equal(kryss(uka(["hytte", "katt", "skøyter"])), undefined, "skøyter has no clue");
  assert.ok(kryss(uka(["hytte", "katt", "skøyter"], { skøyter: "Du har dem på beina når du er på isen" })));
  assert.equal(kryss(uka(["hytte", "katt", "skøyter"], { skøyter: "Gå på skøyter" })), undefined, "the word stands in its own clue");
  assert.deepEqual(weekGames(u, ["kryssord"]).map((g) => g.id), ["ukas-ord", "ukas-kryss"]);
});

test("Ukas kryssord: her words with the parent's meaning before our riddle, and nothing that is hers left out without a reason", () => medMinne(() => {
  const g = kryss(uka(["hytte", "katt", "vott", "ha det", "sommerfuglhage"], { hytte: "Lite hus på fjellet", "ha det": "Det sier du når du går", sommerfuglhage: "Der er det sommerfugler" }))!;
  assert.ok(g.week && g.round);
  for (const seed of [1, 2, 3]) {
    const { qs } = buildRound(g, 1, seed), ord = qs.flatMap((a) => (a.q.kind === "board" ? (a.q.data as Data).k.ord : []));
    const hint = (o: string) => ord.find((x) => x.ord === o)?.hint;
    assert.deepEqual([hint("hytte"), hint("katt"), hint("ha det"), hint("sommerfuglhage")], ["Lite hus på fjellet", "Et dyr som sier mjau", "Det sier du når du går", undefined]);
    for (const o of ord) assert.ok(o.hint, o.ord);
  }
}));

test("Ukas kryssord: many words are two boards, and the one she left comes first", () => medMinne((store) => {
  const u = uka([...GAATER[4].slice(0, 6), ...GAATER[5].slice(0, 6)].map(([o]) => o)), g = kryss(u)!, qs = g.round!(1, null as never, 8);
  assert.equal(qs.length, 2);
  assert.equal(g.seed!(1, 8), 8);
  store.set(`${NØKKEL}uke`, JSON.stringify({ seed: 8, svar: qs[1].answer, tekst: "" }));
  assert.equal(g.seed!(1, 99), 8);
  assert.deepEqual(g.round!(1, null as never, 8).map((q) => q.answer), [qs[1].answer]);
  store.set(`${NØKKEL}uke`, JSON.stringify({ seed: 8, svar: "x", tekst: "" }));
  assert.equal(g.round!(1, null as never, 8).length, 2, "last week's board is of no use");
}));

test("words that are too short or too long for the board", () => {
  const o = (ord: string): Ord => ({ ord, hint: "x" });
  assert.deepEqual(passerUka(["i", "is", "pannekake", "ha det bra", "sommerfuglhage", "17"].map(o)).map((x) => x.ord), ["is", "pannekake", "ha det bra"]);
  assert.equal(ukasKryss(["i", "is", "by"].map(o)), null);
});

test("what the page says", () => {
  const l = (ord: string) => lengde({ ord, bok: bokstaver(ord) });
  assert.deepEqual([l("katt"), l("ha det"), l("T-skjorte"), l("å")], ["4 bokstaver", "5 bokstaver i 2 ord", "8 bokstaver, uten bindestrek", "1 bokstav"]);
  assert.deepEqual([ferdigLinje(0, 7), ferdigLinje(1, 7), ferdigLinje(3, 7)], ["Ingen ord er ferdige ennå.", "1 av 7 ord er ferdig.", "3 av 7 ord er ferdige."]);
  assert.deepEqual([nestenLinje(1), nestenLinje(2)], ["Nesten. 1 bokstav stemmer ikke.", "Nesten. 2 bokstaver stemmer ikke."]);
  assert.ok(ordene(2).length > 100);
});
