/**
 * What a school plan names that the games can practise (ukas.ts): a proposal the parent corrects,
 * from plans written the ways teachers write them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { proposeWeek, tablesIn, wordsIn, type PlanParts } from "./ukas.ts";

const plan = (over: Partial<PlanParts> = {}): PlanParts => ({ days: [], homework: [], reading: [], topics: [], goals: [], ...over });

test("the times tables a line names, however it is written", () => {
  const says: [string, number[]][] = [
    ["Matte: øv på 2-gangen og 5-gangen", [2, 5]], ["Øv på 7-gangen.", [7]], ["Repeter 2- og 5-gangen", [2, 5]],
    ["Vi øver på 2-, 5- og 10-gangen", [2, 5, 10]], ["2, 5 og 10-gangen", [2, 5, 10]], ["2/5-gangen", [2, 5]],
    ["Femgangen og tigangen", [5, 10]], ["øv to-gangen", [2]], ["3 gangen", [3]], ["Gangetabellen for 4", [4]], ["2–5-gangen", [2, 3, 4, 5]],
    ["3-gangetabellen", [3]], ["Syvgangen", [7]],
  ];
  for (const [text, want] of says) assert.deepEqual(tablesIn(text), want, text);
});

test("a number beside something else is no times table", () => {
  for (const text of ["Les side 7 tre ganger", "Les teksten 3 ganger", "Les siden fem ganger", "Gjør oppgave 5 og 6", "Ta en gang til", "Overgangen til 2. trinn", "Gangeleken i gymmen", "12-gangen", "Møt ved inngangen", "i gangen utenfor 2B"]) {
    assert.deepEqual(tablesIn(text), [], text);
  }
});

test("the words after a heading that names them, to the end of the sentence", () => {
  assert.deepEqual(wordsIn("Øveord: katt, hatt, natt."), ["katt", "hatt", "natt"]);
  assert.deepEqual(wordsIn("Øv på ukas ord: skje, skjorte og ski. Les side 12."), ["skje", "skjorte", "ski"]);
  assert.deepEqual(wordsIn("Øveordene er: Norge · Oslo · Bergen"), ["Norge", "Oslo", "Bergen"]);
  assert.deepEqual(wordsIn("Gloser: red, blue, ice cream"), ["red", "blue", "ice cream"]);
  assert.deepEqual(wordsIn("Øveord: «katt», «Katt», «hund»"), ["katt", "hund"], "each once");
});

test("what names no word gives none: the parent writes them in", () => {
  for (const text of ["Øv på ukas ord", "Øv på øveordene i boka.", "Gloser: red – rød, blue – blå", "Les litt hver dag.", "Skriv tre setninger med ukas ord"]) {
    assert.deepEqual(wordsIn(text), [], text);
  }
  assert.deepEqual(wordsIn("Øveord: 12, 14, x2"), [], "numbers are not words");
  assert.deepEqual(wordsIn("Øveord: se arket"), ["se arket"], "what only looks like a word is why the parent confirms");
});

test("a plan for two weeks: each week its own homework, and the topics both", () => {
  const p = plan({
    homework: [
      { week: 2, text: "Øv på 7-gangen. Øveord: hjul, hjem, hjerte." }, { week: 3, text: "Øv på 8-gangen", optional: "Øveord: gjerde, gjøk" },
      { week: 2, text: "Les side 14 tre ganger." },
    ],
    topics: [{ subject: "Matematikk", text: "Gangetabellen · Klokka" }], goals: [{ subject: "Matematikk", text: "Jeg kan 5-gangen" }], reading: ["Barna skal lese 15 minutter hver dag."],
  });
  assert.deepEqual(proposeWeek(p, 2), { tables: [5, 7], words: ["hjul", "hjem", "hjerte"], lines: ["Øv på 7-gangen. Øveord: hjul, hjem, hjerte.", "Gangetabellen · Klokka", "Jeg kan 5-gangen"] });
  assert.deepEqual(proposeWeek(p, 3).words, ["gjerde", "gjøk"]);
  assert.deepEqual(proposeWeek(p, 3).tables, [5, 8]);
  assert.deepEqual(proposeWeek(plan({ homework: [{ week: 2, text: "Les side 120" }] }), 2), { tables: [], words: [], lines: [] }, "a plan that names nothing proposes nothing");
  assert.deepEqual(proposeWeek(p, 9).words, [], "another week's homework is not this week's");
});
