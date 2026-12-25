/**
 * The games' questions (games.ts), made by the hundred at every level and checked: every
 * question is well formed and answerable, and the arithmetic is right when worked out again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, gist, rng, ROUND, roundQuestions, type Question } from "./engine.ts";
import { GAMES, words } from "./games.ts";

const many = (id: string, level: number, n = 300): Question[] => {
  const g = GAMES.find((x) => x.id === id)!;
  const r = rng(level * 1000 + id.length);
  return Array.from({ length: n }, () => g.make(level, r));
};

test("every game, at every level it has, makes well-formed questions its own answer passes", () => {
  for (const g of GAMES) {
    assert.ok(g.levels.length && g.levels.every((l) => l >= 2 && l <= 7), `${g.id} levels`);
    for (const level of g.levels) {
      for (const q of many(g.id, level, 200)) {
        assert.ok(q.prompt.trim(), `${g.id}:${level} has a prompt`);
        if (q.kind === "choose") {
          assert.ok(q.choices.length >= 2 && q.choices.length <= 4, `${g.id}:${level} 2–4 choices: ${q.prompt}`);
          assert.equal(new Set(q.choices).size, q.choices.length, `${g.id}:${level} no choice twice: ${q.choices}`);
          assert.ok(q.answer >= 0 && q.answer < q.choices.length);
          assert.ok(check(q, q.answer));
        } else if (q.kind === "order") {
          assert.ok(q.items.length >= 3, `${g.id}:${level} at least three to order`);
          assert.deepEqual([...q.items].sort(), [...q.answer].sort(), `${g.id}:${level} the answer uses exactly the items`);
          assert.equal(new Set(q.items).size, q.items.length, `${g.id}:${level} items are distinct`);
          assert.notDeepEqual(q.items, q.answer, `${g.id}:${level} never handed over already in order`);
          assert.ok(check(q, q.answer));
        } else {
          assert.ok(q.answer.trim(), `${g.id}:${level} has an answer`);
          assert.ok(check(q, q.answer));
          if (q.kind === "type") for (const a of q.accept ?? []) assert.ok(check(q, a));
        }
      }
    }
  }
});

/** Work a printed sum out again: "12 + 7 =", "(3 + 4) · 5 =", "3/4 av 20 er", "25 % av 80 er". */
function solve(prompt: string): number | null {
  const p = prompt.replace(/−/g, "-").replace(/·/g, "*").replace(/:/g, "/").replace(/,/g, ".");
  let m = /^(\d+)\/(\d+) av (\d+) er$/.exec(p);
  if (m) return (Number(m[3]) / Number(m[2])) * Number(m[1]);
  m = /^(\d+) % av (\d+) er$/.exec(p);
  if (m) return (Number(m[1]) / 100) * Number(m[2]);
  m = /^Det dobbelte av (\d+) er$/.exec(p);
  if (m) return Number(m[1]) * 2;
  m = /^Halvparten av (\d+) er$/.exec(p);
  if (m) return Number(m[1]) / 2;
  m = /^([-\d.()+*/ ]+)=$/.exec(p);
  if (m) return Function(`"use strict"; return (${m[1]});`)() as number;
  return null;
}

test("the arithmetic is right at every level, worked out again from what she sees", () => {
  let worked = 0;
  for (const level of [2, 3, 4, 5, 6, 7]) {
    for (const q of many("regn", level)) {
      if (q.kind !== "type") continue;
      const v = solve(q.prompt.trim());
      if (v === null) continue;
      worked++;
      assert.ok(Math.abs(v - Number(q.answer.replace(",", "."))) < 1e-9, `${q.prompt} ${q.answer} (worked: ${v})`);
      assert.doesNotMatch(q.answer, /\./, `${q.prompt} ${q.answer}: a decimal comma, as in the question`);
    }
  }
  assert.ok(worked > 1000, "most of the sums were checked");
});

test("level 2 stays inside 20, and level 7 knows that multiplication comes first", () => {
  for (const q of many("regn", 2)) if (q.kind === "type") assert.ok(Number(q.answer) >= 0 && Number(q.answer) <= 20, q.prompt);
  const r = rng(3);
  const seven = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "regn")!.make(7, r));
  const mixed = seven.find((q) => /^\d \+ \d · \d =$/.test(q.prompt))!;
  const [a, b, c] = mixed.prompt.match(/\d/g)!.map(Number);
  assert.equal(mixed.kind === "type" && mixed.answer, String(a + b * c));
});

test("the clock in words, as taught", () => {
  assert.equal(words(3, 0), "tre");
  assert.equal(words(3, 15), "kvart over tre");
  assert.equal(words(3, 20), "ti på halv fire");
  assert.equal(words(3, 30), "halv fire");
  assert.equal(words(3, 40), "ti over halv fire");
  assert.equal(words(12, 45), "kvart på ett");
  for (const q of many("klokke", 2)) if (q.kind === "choose") assert.match(q.choices[q.answer], /^(halv )?\p{L}+$/u, "level 2 is whole and half hours");
});

test("time spans add up", () => {
  for (const q of many("klokke", 6)) {
    const m = /^Fra (\d\d):(\d\d) til (\d\d):(\d\d)\./.exec(q.prompt);
    if (!m || q.kind !== "type") continue;
    const span = (Number(m[3]) * 60 + Number(m[4]) - Number(m[1]) * 60 - Number(m[2]) + 1440) % 1440;
    assert.equal(Number(q.answer), span, q.prompt);
  }
});

test("a scrambled word is the answer's own letters, never the answer as written", () => {
  for (const level of [2, 3, 4, 5, 6, 7]) {
    for (const q of many("stav", level, 100)) {
      assert.equal(q.kind, "type");
      if (q.kind !== "type") continue;
      const tiles = [...q.visual!.matchAll(/<span>(.)<\/span>/gu)].map((m) => m[1].toLocaleLowerCase("nb"));
      assert.deepEqual([...tiles].sort(), [...q.answer].sort(), q.answer);
      assert.notEqual(tiles.join(""), q.answer);
    }
  }
});

test("alphabetical order is the dictionary's, with æ, ø and å last", () => {
  for (const q of many("ordbok", 4, 100)) {
    if (q.kind !== "order") continue;
    assert.deepEqual(q.answer, [...q.items].sort((a, b) => a.localeCompare(b, "nb")));
  }
  assert.ok(["ål", "ørn", "and"].sort((a, b) => a.localeCompare(b, "nb")).join() === "and,ørn,ål");
});

test("Norwegian forms that bokmål allows two ways are both right", () => {
  const r = rng(11);
  const qs = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "ordklasse")!.make(5, r));
  const jenta = qs.find((q) => q.kind === "type" && q.answer === "jenta");
  assert.ok(jenta && check(jenta, "jenten") && check(jenta, "Jenta"));
  const r6 = rng(12);
  const vs = Array.from({ length: 400 }, () => GAMES.find((g) => g.id === "ordklasse")!.make(6, r6));
  const hoppet = vs.find((q) => q.kind === "type" && q.answer === "hoppet");
  assert.ok(hoppet && check(hoppet, "hoppa") && check(hoppet, "har hoppet"));
});

test("an English sentence is built back to the sentence, whatever words repeat", () => {
  for (const level of [4, 5, 6, 7]) {
    for (const q of many("setning", level, 60)) {
      assert.equal(q.kind, "order");
      if (q.kind !== "order") continue;
      assert.match(q.answer.join(" ").replace(/\u200b/g, ""), /^[A-Z][a-z]* [\w, ]+$/);
      assert.match(q.prompt, /^Make the (sentence \(\.\)|question \(\?\))$/, "the prompt says how it ends");
      assert.notEqual(q.items.join(" "), q.answer.join(" "), "never given already in order");
    }
  }
});

/* ── every game and level, round by round: what a child who is right must be able to count on ── */

const SEEDS = 60;
const rounds = (id: string, level: number): Question[][] => {
  const g = GAMES.find((x) => x.id === id)!;
  return Array.from({ length: SEEDS }, (_, s) => roundQuestions(g, level, s * 7919 + 1));
};
const ALL = GAMES.flatMap((g) => g.levels.map((level) => ({ id: g.id, level, name: `${g.id}:${level}`, rounds: rounds(g.id, level) })));
const of = (id: string, ...levels: number[]) => ALL.filter((x) => x.id === id && (!levels.length || levels.includes(x.level))).flatMap((x) => x.rounds.flat());
const right = (q: Question) => (q.kind === "choose" ? q.choices[q.answer] : q.kind === "order" ? q.answer.join(" ") : q.answer);

test("a round is ten questions and none comes twice, by what she sees; five rounds are not the same ten", () => {
  for (const { name, rounds } of ALL) {
    for (const qs of rounds) {
      assert.equal(qs.length, ROUND, name);
      assert.equal(new Set(qs.map(gist)).size, ROUND, name);
      // The letter tiles are mixed anew each time, and a new mix is no new riddle: left out here.
      const seen = qs.map((q) => [q.prompt, q.visual?.includes("sp-tiles") ? "" : q.visual, right(q)].join("|"));
      assert.equal(new Set(seen).size, ROUND, `${name}: ${seen.join("\n")}`);
    }
    for (let k = 0; k + 5 <= SEEDS; k += 5) assert.ok(new Set(rounds.slice(k, k + 5).flat().map(gist)).size >= 18, `${name}: five rounds`);
  }
});

test("pressing the same key, or the same answer, all the way never gives a star", () => {
  for (const { name, rounds } of ALL) for (const qs of rounds) {
    const n = new Map<string, number>();
    for (const q of qs) if (q.kind === "choose") for (const x of [`key ${q.answer + 1}`, `answer ${right(q)}`]) n.set(x, (n.get(x) ?? 0) + 1);
    for (const [x, times] of n) assert.ok(times < 6, `${name}: ${x} right ${times} times`);
  }
});

test("where the choices are always the same, each is right about as often as the others", () => {
  for (const [id, level] of [["tall", 3], ["tegn", 2], ["ordklasse", 3], ["ordklasse", 4]] as const) {
    const qs = of(id, level), n = new Map<string, number>();
    for (const q of qs) n.set(right(q), (n.get(right(q)) ?? 0) + 1);
    assert.equal(n.size, 3, `${id}:${level}`);
    for (const [x, times] of n) assert.ok(times / qs.length > 0.26 && times / qs.length < 0.41, `${id}:${level} ${x}: ${times} of ${qs.length}`);
  }
});

test("a number among the choices has its own key, and no item is another item's key", () => {
  for (const { name, rounds } of ALL) for (const q of rounds.flat()) {
    const shown = q.kind === "choose" ? q.choices : q.kind === "order" ? q.items : [];
    if (q.kind === "choose" && shown.some((c) => /^\d+$/.test(c))) assert.deepEqual(shown, shown.map((_, k) => String(k + 1)), `${name}: ${q.prompt}`);
    for (const [k, c] of shown.entries()) if (/^\d$/.test(c) && Number(c) >= 1 && Number(c) <= shown.length) assert.equal(c, String(k + 1), `${name}: ${q.prompt} ${shown}`);
  }
});

/** One right answer: how many of the choices are right, worked out here from what is on the screen. */
function onlyOne(q: Question, isRight: (choice: string) => boolean): void {
  assert.equal(q.kind, "choose", q.prompt);
  if (q.kind !== "choose") return;
  assert.deepEqual(q.choices.filter(isRight), [q.choices[q.answer]], `${q.prompt} ${q.choices.join(" / ")}`);
}
/** The hands on the face, read back. */
function face(visual: string): [number, number] {
  const [hour, minute] = [...visual.matchAll(/rotate\(([\d.]+) 50 50\)"\/>\s*(?=<line|<circle)/g)].map((m) => Number(m[1])).slice(-2);
  return [Math.floor(hour / 30) || 12, Math.round(minute / 6)];
}

test("Klokka: one of the times is on the clock, and the part of the day fits it", () => {
  for (const q of of("klokke", 2, 3, 4)) {
    const digital = /^En digital klokke viser (\d\d):(\d\d)/.exec(q.prompt);
    const [h, m] = digital ? [Number(digital[1]), Number(digital[2])] : face(q.visual!);
    if (q.kind === "choose") { onlyOne(q, (c) => c === words(h, m)); continue; }
    const [H, M] = right(q).split(":").map(Number);
    assert.deepEqual([H % 12, M], [h % 12, m], `${q.prompt} ${h}:${m} → ${right(q)}`);
    if (q.prompt.startsWith("Det er ettermiddag.")) assert.ok(H >= 13 && H < 18, right(q));
    else { assert.match(q.prompt, /^Det er kveld\./); assert.ok(H >= 18 && H < 24, right(q)); }
  }
  const halvFire = of("klokke", 3).filter((q) => q.kind === "choose" && right(q) === "halv fire");
  assert.ok(halvFire.length && halvFire.every((q) => q.kind === "choose" && q.choices.includes("halv tre")), "the usual mistake is always offered");
});

test("Klokka 7: a film has whole hours and minutes, ends the same day, and its end can be typed the ways one writes a time", () => {
  let films = 0;
  for (const q of of("klokke", 7)) {
    const m = /^Filmen begynner (\d\d):(\d\d) og varer i ([1-9]\d*) t ([1-9]\d*) min\./.exec(q.prompt);
    if (!m) { assert.match(q.prompt, /^Fra /); continue; }
    films++;
    const end = Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) * 60 + Number(m[4]), t = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
    assert.ok(end < 24 * 60, q.prompt);
    for (const way of [t, t.replace(":", "."), t.replace(":", "")]) assert.ok(check(q, way), `${q.prompt} ${way}`);
  }
  assert.ok(films > 50);
});

test("Tallmønster 3: one sign fits, and the sides are close enough to have to be worked out", () => {
  let both = 0;
  for (const q of of("tall", 3)) {
    const [L, R] = q.prompt.split("☐").map((side) => side.split("+").reduce((n, x) => n + Number(x), 0));
    onlyOne(q, (c) => (c === "<" ? L < R : c === ">" ? L > R : L === R));
    assert.ok(Math.abs(L - R) <= 3 && R > 0, q.prompt);
    if (q.prompt.split("+").length === 3) both++;
  }
  assert.ok(both > 100, "now and then a sum on both sides");
});

test("Tallmønster 2 and 4: one number is even, or odd; a row goes on by the same step", () => {
  let parity = 0;
  for (const q of of("tall", 2, 4)) {
    const row = q.prompt.match(/\d+/g)!.map(Number), m = /et (partall|oddetall)\?/.exec(q.prompt);
    if (m) { parity++; assert.deepEqual(row.filter((n) => (n % 2 === 0) === (m[1] === "partall")), [Number(right(q))], q.prompt); assert.equal(row.length, 4); }
    else { assert.ok(row.every((n, i) => i === 0 || n - row[i - 1] === row[1] - row[0]), q.prompt); assert.equal(Number(right(q)), row[3] + row[1] - row[0]); assert.ok(Number(right(q)) >= 0, q.prompt); }
  }
  assert.ok(parity > 50);
});

test("Kalender: worked out again from the days and the months", () => {
  const DAYS = "mandag tirsdag onsdag torsdag fredag lørdag søndag".split(" "), MONTHS = "januar februar mars april mai juni juli august september oktober november desember".split(" ");
  const LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  for (const q of of("kalender")) {
    const names = q.prompt.match(new RegExp([...DAYS, ...MONTHS].join("|"), "gi"))!.map((x) => x.toLowerCase()), ring = DAYS.includes(names[0]) ? DAYS : MONTHS;
    const step = (n: number) => (c: string) => c === ring[(ring.indexOf(names[0]) + n + ring.length * 2) % ring.length];
    const days = Number(/(\d) dager/.exec(q.prompt)?.[1]);
    if (q.kind === "order") assert.ok(q.answer.length === 4 && q.answer.every((x, i) => i === 0 || ring.indexOf(x) > ring.indexOf(q.answer[i - 1])), right(q));
    else if (/ mellom /.test(q.prompt)) { assert.equal(ring.indexOf(names[1]), ring.indexOf(names[0]) + 2, q.prompt); onlyOne(q, step(1)); }
    else if (/ etter | i morgen/.test(q.prompt)) onlyOne(q, step(1));
    else if (/ før | i går/.test(q.prompt)) onlyOne(q, step(-1));
    else if (/ om \d dager/.test(q.prompt)) onlyOne(q, step(days));
    else if (/ for \d dager siden/.test(q.prompt)) onlyOne(q, step(-days));
    else if (/^Hvor mange dager/.test(q.prompt)) assert.equal(Number(right(q)), LEN[MONTHS.indexOf(names[0])], q.prompt);
    else { assert.match(q.prompt, /Hvilket nummer er/); assert.equal(Number(right(q)), MONTHS.indexOf(names[1]) + 1, q.prompt); }
  }
});

test("Rim: one choice ends in the same sound, and the syllables are the vowels one hears", () => {
  // From the last stressed vowel on; double letters are one sound, and the d in nd and ld is silent.
  const end = (w: string) => (/[aeiouyæøå]+[^aeiouyæøå]+(?:e|er|el)$|[aeiouyæøå]+[^aeiouyæøå]*$/.exec(w === "fiol" ? "ol" : w)![0]).replace(/(.)\1/g, "$1").replace(/([nl])d/, "$1");
  for (const q of of("rim")) {
    const w = /«(.+)»/.exec(q.prompt)![1];
    if (q.prompt.startsWith("Hvilket ord rimer")) onlyOne(q, (c) => c !== w && end(c) === end(w));
    else onlyOne(q, (c) => Number(c) === w.replace(/au|ei|øy/g, "a").match(/[aeiouyæøå]/g)!.length);
  }
});

test("Ordklasser: the word is asked about in a sentence that has it once, and its class there is always the same", () => {
  const cls = new Map<string, string>();
  for (const q of of("ordklasse", 3, 4, 7)) {
    const [, s, w] = /^«(.+)»  Hvilken ordklasse er «(.+)»\?$/.exec(q.prompt)!;
    assert.equal(s.toLowerCase().match(/\p{L}+/gu)!.filter((x) => x === w).length, 1, q.prompt);
    assert.equal(cls.get(q.prompt) ?? right(q), right(q), q.prompt);
    cls.set(q.prompt, right(q));
  }
});

test("Ordklasser 5 and 6 take the forms bokmål has side by side, and no others", () => {
  const ask = (level: number, prompt: string) => many("ordklasse", level, 3000).find((q) => q.prompt.startsWith(prompt))!;
  assert.ok(check(ask(5, "et eple  →  Bestemt form flertall"), "epla") && check(ask(5, "et hus  →  Bestemt form flertall"), "husa"));
  assert.ok(check(ask(5, "ei ku  →  Ubestemt form flertall"), "kyr"));
  for (const [verb, bad] of [["å sove", "sova"], ["å synge", "sunga"], ["å skrive", "skreva"], ["å drikke", "drukka"]]) {
    const q = ask(6, `${verb}  →  Har …`);
    assert.ok(check(q, right(q)) && check(q, `har ${right(q)}`) && !check(q, bad) && !check(q, `har ${bad}`), `${verb}: ${bad}`);
  }
});

test("Skilletegn: each wrong sentence has one thing wrong, and the sign belongs to the sentence", () => {
  const sign = new Map<string, string>();
  for (const q of of("tegn", 2)) {
    assert.equal(sign.get(q.prompt) ?? right(q), right(q), q.prompt);
    sign.set(q.prompt, right(q));
    // A question starts with a question word or its verb; nothing else here does.
    assert.equal(/«(Hv\p{L}+|Når|Kan|Vil|Har|Liker|Er) /u.test(q.prompt), right(q) === "spørsmålstegn (?)", q.prompt);
  }
  for (const q of of("tegn", 3)) {
    if (q.kind !== "choose") continue;
    const r = right(q);
    assert.equal(q.choices.length, 4, r);
    assert.match(r, /^«\p{Lu}.*[.?]»$/u);
    for (const c of q.choices) if (c !== r) {
      assert.equal(c.toLowerCase(), r.toLowerCase());
      assert.equal([...c].filter((x, i) => x !== [...r][i]).length, 1, `${c} / ${r}`);
    }
  }
  for (const q of of("tegn", 4)) {
    if (q.kind !== "choose") continue;
    const bare = (s: string) => s.replace(/,/g, "");
    assert.equal(q.choices.length, 4);
    assert.ok(q.choices.every((c) => bare(c) === bare(right(q)) && c.split(",").length <= 2), q.choices.join(" / "));
    assert.equal(right(q).split(",").length, 2, "one comma");
    assert.ok(q.choices.includes(bare(right(q))), "leaving it out is always offered");
  }
});

test("Words and Spell it: a right English word is never wrong, and never stands among the wrong ones", () => {
  for (const level of [2, 3, 4, 5, 6, 7]) {
    const english = new Map<string, Question>();
    for (const q of of("spell", level)) english.set(/«(.+)»/.exec(q.prompt)![1], q);
    assert.ok(english.size >= 20, `${level}: ${english.size} words`);
    for (const q of of("ord", level)) {
      const m = /^Hva heter «(.+)» på engelsk\?$/.exec(q.prompt);
      if (m) onlyOne(q, (c) => check(english.get(m[1])!, c));
      else { const en = /^What is «(.+)» in Norwegian\?$/.exec(q.prompt)![1]; onlyOne(q, (c) => check(english.get(c)!, en)); }
    }
  }
  const ask = (level: number, no: string) => many("spell", level, 1500).find((q) => q.prompt === `Skriv «${no}» på engelsk`)!;
  for (const [level, no, en] of [[2, "hei", "hi"], [4, "sko", "shoe"], [6, "by", "city"], [5, "liten", "little"], [5, "rask", "quick"], [6, "redd", "scared"], [5, "vanskelig", "hard"], [7, "eventyr", "adventure"], [3, "is", "ice"], [6, "nabo", "neighbor"], [2, "pappa", "daddy"], [5, "å løpe", "run"]] as const)
    assert.ok(check(ask(level, no), en), `${no} = ${en}`);
});
