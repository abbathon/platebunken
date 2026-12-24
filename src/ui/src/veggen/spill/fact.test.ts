/** The finished fact (fact.ts): for every question the games can make, whole, true and with nothing left open. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, roundQuestions, type Question } from "./engine.ts";
import { fact, factText } from "./fact.ts";
import { GAMES } from "./games.ts";

const type = (prompt: string, answer: string, over: object = {}) => ({ kind: "type", prompt, answer, ...over }) as Question;
const choose = (prompt: string, answer: string) => ({ kind: "choose", prompt, choices: ["zz", answer], answer: 1 }) as Question;

test("the fact as she should remember it, one of each kind", () => {
  const says: [Question, string][] = [
    [type("7 · 8 =", "56"), "7 · 8 = 56"], [type("5 + ☐ = 12", "7"), "5 + 7 = 12"], [type("Det dobbelte av 12 er", "24"), "Det dobbelte av 12 er 24"],
    [type("7 · x = 35.  x =", "5"), "7 · 5 = 35"], [type("x + 27 = 32.  x =", "5"), "5 + 27 = 32"], [type("2, 4, 6, 8, …  Hva kommer nå?", "10"), "2, 4, 6, 8, 10"],
    [choose("14 + 3  ☐  17", "="), "14 + 3 = 17"], [type("Hvilket av tallene er et partall?  3, 10, 19, 7", "10"), "10 er et partall"],
    [choose("Hva er klokka?", "halv fem"), "Klokka er halv fem"], [choose("En digital klokke viser 04:30. Hva er klokka?", "halv fem"), "04:30 er halv fem"],
    [type("Fra 07:30 til 08:30. Hvor mange minutter?", "60", { unit: "min" }), "Fra 07:30 til 08:30 er det 60 min"],
    [choose("Hvilken dag kommer rett etter fredag?", "lørdag"), "Lørdag kommer rett etter fredag"], [choose("I dag er det torsdag. Hvilken dag var det i går?", "onsdag"), "I går var det onsdag"],
    [choose("I dag er det mandag. Hvilken dag er det om 4 dager?", "fredag"), "Om 4 dager er det fredag"],
    [type("Hvor mange dager har februar når det ikke er skuddår?", "28", { unit: "dager" }), "Februar har 28 dager når det ikke er skuddår"],
    [type("Januar er måned nummer 1. Hvilket nummer er mars?", "3"), "Mars er måned nummer 3"],
    [choose("Hvilket ord rimer på «sol»?", "stol"), "«stol» rimer på «sol»"], [choose("Hvor mange stavelser har «brød»?", "1"), "«brød» har 1 stavelse"],
    [choose("«Boka ligger på hylla.»  Hvilken ordklasse er «på»?", "preposisjon"), "«på» er en preposisjon"],
    [choose("Hvilket tegn passer best på slutten?  «Hva heter du ☐»", "spørsmålstegn (?)"), "«Hva heter du?»"],
    [choose("Hvilken setning er skrevet riktig?", "«Jeg bor i Norge.»"), "«Jeg bor i Norge.»"],
    [choose("What is «blue» in Norwegian?", "blå"), "blue = blå"], [type("Skriv «gutt» på engelsk", "boy"), "gutt = boy"],
    [type("en bil  →  Bestemt form entall:", "bilen"), "en bil → Bestemt form entall: bilen"], [type("Den skinner på himmelen om dagen", "sol"), "sol"],
    [{ kind: "order", prompt: "Sett tallene i rekkefølge, minst først", items: [], answer: ["-3", "0", "7"] }, "-3 < 0 < 7"],
    [{ kind: "order", prompt: "Make the question (?)", items: [], answer: ["Is", "it", "it\u200b"] }, "Is it it?"],
    [{ kind: "order", prompt: "Sett ordene i alfabetisk rekkefølge", items: [], answer: ["and", "bil"] }, "and, bil"],
  ];
  for (const [q, want] of says) assert.equal(factText(q), want);
});

test("a question this does not know gives the answer to her, and the question with it to the parent", () => {
  const q = choose("Hvorfor tok Mia med paraply?", "Fordi det regnet");
  assert.deepEqual(fact(q), ["", "Fordi det regnet", ""]);
  assert.equal(factText(q), "Hvorfor tok Mia med paraply? Fordi det regnet");
});

test("one of the other right answers stands in the fact when she wrote that one", () => {
  const q = type("Skriv «mamma» på engelsk", "mum", { accept: ["mom", "mother"] });
  assert.deepEqual(fact(q, " Mom "), ["mamma = ", "mom", ""]);
  assert.deepEqual(fact(q, "mum"), ["mamma = ", "mum", ""]);
  assert.deepEqual(fact(type("Det er kveld. Hva viser klokka, digitalt?", "18:25", { accept: ["1825"] }), "1825"), ["Klokka er ", "18:25", ""], "a time is shown as a time");
});

test("every question of every game, at every level: the fact holds the right answer, and nothing is left open", () => {
  for (const g of GAMES) for (const level of g.levels) for (let seed = 1; seed <= 25; seed++) for (const q of roundQuestions(g, level, seed)) {
    if (q.kind !== "type" && q.kind !== "choose" && q.kind !== "order") continue;
    const [before, a, after] = fact(q), all = before + a + after, where = `${g.id} ${level}: ${q.prompt} → ${all}`;
    assert.ok(a.length > 0, where);
    assert.ok(!/☐|…|undefined/.test(all), where);
    // A question mark may stand in a sentence that is the answer; never in what the fact adds.
    assert.ok(!/\?/.test(before.replace(/«.*/s, "")) && !/\?/.test(after), where);
    if (g.id === "stav") assert.equal(all, q.kind === "type" ? q.answer : "", "a riddle's fact is the word");
    if (q.kind === "type") {
      const bare = a.replace(/ (min|dager)$/, "");
      assert.ok(check(q, bare), where);
      if (g.id === "regn") {
        const m = /^(-?[\d ()+·:−-]+) = (-?\d+)$/.exec(all), sum = m && !/%|\//.test(all) ? Number(new Function(`return ${m[1].replace(/·/g, "*").replace(/:/g, "/").replace(/−/g, "-")}`)()) : null;
        if (m && sum !== null) assert.ok(Math.abs(sum - Number(m[2])) < 1e-9, `the sum is true: ${where}`);
      }
    }
  }
});
