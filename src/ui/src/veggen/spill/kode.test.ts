/**
 * Kodeknekkeren: every stored code is the only one that fits, needs every guess, and is found one guess at a time with the
 * notebook beside it, proved here with a solver of its own; and what the page says is true and is right Norwegian.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, shuffle } from "./engine.ts";
import { brokenLine, dealt, kode, LEVELS, noteLine, rosette, rule, takenLine, trouble, whereLine, type Data } from "./kode.ts";
import { OPPGAVER } from "./kodeoppgaver.ts";
import { answerTo, blank, fits, fromClue, fromNotes, know, known, meaning, mistakes, nextStep, words, write, written, type Clue, type Fact, type Notes, type Rules, type Step } from "./kodetenk.ts";

const levels = Object.keys(LEVELS).map(Number);

// ── a solver that shares nothing with the game ──────────────────────
/** Every row of n beads in k colours. `most`: how often a colour may come. */
function rows(n: number, k: number, most: number): string[] {
  let out = [""];
  for (let i = 0; i < n; i++) out = out.flatMap((s) => Array.from({ length: k }, (_, c) => s + (c + 1)));
  return out.filter((s) => [...s].every((c) => s.split(c).length - 1 <= most));
}
/** "12": one in its place, two in the code but not there. Counted the usual way: all that are alike, less those in place. */
function reply(code: string, guess: string): string {
  const place = [...guess].filter((c, i) => code[i] === c).length;
  let alike = 0;
  for (const c of "123456") alike += Math.min(code.split(c).length, guess.split(c).length) - 1;
  return `${place}${alike - place}`;
}
const fitting = (among: string[], clues: string[][]) => among.filter((code) => clues.every(([g, a]) => reply(code, g) === a));
const split = (line: string) => { const [code, ...cs] = line.split(" "); return { code, clues: cs.map((c) => c.split(":")) }; };

test("one code fits, whichever way she reads «kan komme to ganger», and every guess is needed for it", () => {
  for (const level of levels) {
    const { n, k, twice } = LEVELS[level], wide = rows(n, k, twice ? n : 1), narrow = rows(n, k, twice ? 2 : 1);
    for (const line of OPPGAVER[level]) {
      const { code, clues } = split(line);
      assert.ok(narrow.includes(code), line);
      assert.deepEqual(fitting(wide, clues), [code], line);
      clues.forEach((_, j) => assert.ok(fitting(narrow, clues.filter((_, i) => i !== j)).length > 1, `${line}: guess ${j + 1} is not needed`));
      for (const [g, a] of clues) {
        assert.equal(new Set(g).size, n, `${line}: no colour twice in a guess, so each bead has one meaning`);
        assert.ok(g !== code && Number(a[0]) < n, line);
      }
    }
  }
});

test("the levels are the ladder: how many codes, how many guesses, and what kind of answers", () => {
  assert.deepEqual(kode.levels, levels);
  const count = (l: number) => OPPGAVER[l].map((x) => split(x).clues.length);
  assert.ok(OPPGAVER[1].length >= 12 && [2, 3, 4, 5].every((l) => OPPGAVER[l].length >= 30));
  assert.ok(OPPGAVER[1].every((x) => split(x).clues.every(([, a]) => a[1] === "0")), "level 1: no «er med, men står feil»");
  assert.ok(OPPGAVER[2].every((x) => split(x).clues.some(([, a]) => a[1] !== "0")), "level 2: always one of them");
  assert.deepEqual([[...new Set(count(2))], [...new Set(count(3))], [...new Set(count(4))].sort(), [...new Set(count(5))].sort()], [[3], [4], [4, 5], [4, 5]]);
  const pairs = OPPGAVER[5].filter((x) => new Set(split(x).code).size === 3).length;
  assert.ok(pairs > 20 && pairs < OPPGAVER[5].length - 5, `level 5: a colour comes twice in ${pairs} of ${OPPGAVER[5].length}, so she cannot know that it does`);
});

/** The same code with its places moved, its colours changed and its guesses in another order. */
function face(line: string): string {
  const { code, clues } = split(line), seen: string[] = [];
  const orders = (k: number): number[][] => (k === 0 ? [[]] : orders(k - 1).flatMap((p) => Array.from({ length: k }, (_, i) => [...p.slice(0, i), k - 1, ...p.slice(i)])));
  for (const p of orders(code.length)) for (const o of orders(clues.length)) {
    const name = new Map<string, number>(), turn = (s: string) => p.map((i) => { if (!name.has(s[i])) name.set(s[i], name.size + 1); return name.get(s[i]); }).join("");
    seen.push([turn(code), ...o.map((i) => `${turn(clues[i][0])}:${clues[i][1]}`)].join(" "));
  }
  return seen.sort()[0];
}
test("no two stored codes of a level are the same one turned about", () => {
  for (const level of levels) assert.equal(new Set(OPPGAVER[level].map(face)).size, OPPGAVER[level].length, `level ${level}`);
});

const lineOf = (q: Clue) => [q.g.join(""), `${q.right}${q.wrong}`];
test("the seed changes colours, places and order, and the code is still the only one", () => {
  for (const level of levels) {
    const { n, k, twice } = LEVELS[level], wide = rows(n, k, twice ? n : 1), looks = new Set<string>(), met = new Set<number>();
    for (const line of OPPGAVER[level]) for (let seed = 1; seed <= 12; seed++) {
      const d = dealt(line, level, rng(seed * 977));
      if (seed <= 4) assert.deepEqual(fitting(wide, d.clues.map(lineOf)), [d.code.join("")], line);
      looks.add(JSON.stringify([d.code, d.clues]));
      d.code.forEach((c) => met.add(c));
    }
    assert.equal(met.size, k);
    assert.ok(looks.size > OPPGAVER[level].length * 11, `level ${level}: ${looks.size}`);
  }
});

test("the answer to a guess is counted right, also for a code with a colour twice", () => {
  for (const { n, k, twice } of Object.values(LEVELS)) {
    const codes = rows(n, k, twice ? n : 1), guesses = rows(n, k, 1), r = rng(n * k);
    for (let i = 0; i < 1500; i++) { const c = r.pick(codes), g = r.pick(guesses), a = answerTo([...c].map(Number), [...g].map(Number)); assert.equal(`${a.right}${a.wrong}`, reply(c, g)); }
  }
});

// ── the thinking ────────────────────────────────────────────────────
/** Does this code agree with what the notebook says? Read straight from her marks. */
const agrees = (r: Rules, m: Notes, code: string) =>
  m.colour.every((x, c) => !x || (x === "med") === code.includes(String(c + 1))) && m.cell.every((x, at) => !x || (x === "her") === (code[at % r.n] === String(Math.floor(at / r.n) + 1)));
const holds = (code: string, f: Fact) => ("i" in f ? (code[f.i] === String(f.c)) === (f.is === "her") : code.includes(String(f.c)) === (f.is === "med"));

test("every code is found one guess at a time, in any order, and each step follows from that guess and the notebook alone", () => {
  const kinds = new Map<number, Set<string>>();
  for (const level of levels) {
    const r = LEVELS[level], all = rows(r.n, r.k, r.twice ? r.n : 1), had = new Set<string>();
    kinds.set(level, had);
    for (const line of OPPGAVER[level]) for (const seed of [3, 8]) {
      const d = dealt(line, level, rng(seed)), pick = rng(seed + 100);
      let m = blank(r);
      for (let guard = 0; written(r, m).includes(0); guard++) {
        const steps = [...fromNotes(r, m), ...d.clues.flatMap((q, j) => fromClue(r, m, q, j))];
        assert.ok(steps.length && guard < 60, `${line}: stuck at ${written(r, m)}`);
        const may = all.filter((c) => agrees(r, m, c));
        for (const s of steps) {
          had.add(s.how);
          assert.ok(s.facts.length && s.facts.every((f) => !known(r, know(r, m), f)), "always something new");
          const left = s.clue === null ? may : fitting(may, [lineOf(d.clues[s.clue])]);
          for (const f of s.facts) assert.ok(left.every((c) => holds(c, f)), `${line}: ${s.why}`);
        }
        m = write(r, m, pick.pick(steps).facts);
        assert.deepEqual(mistakes(r, m, d.code), []);
        assert.equal(trouble(r, m), null);
      }
      assert.deepEqual(written(r, m), d.code, line);
    }
  }
  // The kind of thought is what makes a level (note 30 §6.3): "in it, but in the wrong place" first comes at level 2.
  assert.ok(!kinds.get(1)!.has("feil-må") && kinds.get(2)!.has("feil-må"));
  assert.ok(["ellers-ut", "ellers-her"].some((x) => kinds.get(5)!.has(x)));
});

test("«Vis meg hvor» leads all the way, also from what she has found out herself", () => {
  for (const level of levels) for (const line of OPPGAVER[level]) {
    const r = LEVELS[level], d = dealt(line, level, rng(5)), x = rng(9);
    let m = blank(r);
    // Some notes of her own, all true.
    for (let i = 0; i < 4; i++) { const c = x.int(1, r.k), at = x.int(0, r.n - 1); m = write(r, m, [d.code[at] === c ? { c, i: at, is: "her" } : { c, i: at, is: "nei" }]); }
    for (let guard = 0; written(r, m).includes(0); guard++) {
      const s = nextStep(r, d.clues, m);
      assert.ok(s && guard < 60, line);
      m = write(r, m, s.facts);
    }
    assert.deepEqual(written(r, m), d.code);
    assert.equal(nextStep(r, d.clues, m)?.facts.some((f) => "i" in f && f.is === "her") ?? false, false);
  }
});

test("the notebook: what follows by itself, what is taken, and marks that cannot all be right", () => {
  const r = LEVELS[3], twice = LEVELS[5], m = write(r, blank(r), [{ c: 2, i: 1, is: "her" }, { c: 4, is: "ut" }]);
  const k = know(r, m), at = (c: number, i: number) => k.can[(c - 1) * r.n + i];
  assert.deepEqual([at(2, 1), at(2, 0), at(1, 1), at(1, 0), at(4, 3)], [true, false, false, true, false]);
  assert.deepEqual([k.in[1], k.out[3], k.out[0]], [true, true, false]);
  const t = know(twice, write(twice, blank(twice), [{ c: 2, i: 1, is: "her" }]));
  assert.deepEqual([t.can[4 + 0], t.can[0 + 1]], [true, false], "where a colour may come twice, only the place is taken");
  assert.equal(takenLine(r, m, 4, 0), "Gul er ikke med, så hele raden er strøket.");
  assert.equal(takenLine(r, m, 1, 1), "Du har satt ring ved blå på plass 2, så den plassen er tatt.");
  assert.equal(takenLine(r, m, 2, 3), "Blå har fått plass 2, og ingen farge kommer to ganger.");
  assert.equal(trouble(r, m), null);
  assert.equal(trouble(r, write(r, blank(r), [1, 2, 3, 4, 5].map((c): Fact => ({ c, i: 2, is: "nei" })))), "På plass 3 er alle fargene strøket. Da er et av kryssene feil.");
  assert.equal(trouble(r, write(r, blank(r), [{ c: 1, is: "med" }, ...[0, 1, 2, 3].map((i): Fact => ({ c: 1, i, is: "nei" }))])), "Rød er med, men har ingen plass igjen. Da er et av merkene feil.");
  assert.deepEqual(mistakes(r, m, [1, 2, 4, 3]), [{ c: 4, is: "ut" }]);
  assert.deepEqual(mistakes(r, m, [1, 3, 2, 5]), [{ c: 2, i: 1, is: "her" }]);
});

// ── the words ───────────────────────────────────────────────────────
test("the answers in words: every one there can be", () => {
  const say = (n: number, right: number, wrong: number) => words(n, { right, wrong }).join(" ");
  assert.equal(say(3, 0, 2), "Ingen på riktig plass. To er med, men står feil. Én er ikke med.");
  assert.equal(say(3, 1, 2), "Én på riktig plass. To er med, men står feil.");
  assert.equal(say(4, 2, 0), "To på riktig plass. To er ikke med.");
  assert.equal(say(4, 0, 4), "Alle er med, men alle står feil.");
  assert.equal(say(2, 0, 2), "Begge er med, men begge står feil.");
  assert.equal(say(2, 0, 0), "Ingen er med.");
  assert.equal(say(4, 4, 0), "Alle er på riktig plass.", "her own code can be one of the guesses");
  for (const n of [2, 3, 4]) {
    const all = new Set<string>();
    let count = 0;
    for (let right = 0; right <= n; right++) for (let wrong = 0; right + wrong <= n; wrong++) { all.add(say(n, right, wrong)); count++; if (right < n) assert.match(meaning(n, { right, wrong }), /^\p{Lu}.+\.$/u); }
    assert.equal(all.size, count, "no two answers read alike");
  }
  assert.equal(meaning(4, { right: 1, wrong: 2 }), "Én står der den skal, to skal til andre plasser, og én er ikke i koden. Svaret sier ikke hvilke.");
  assert.equal(meaning(2, { right: 1, wrong: 0 }), "Én står der den skal, og én er ikke i koden. Svaret sier ikke hvilken som er hvilken.");
});

test("the other lines", () => {
  assert.equal(rule(LEVELS[1]), "Finn koden: to perler på rad. Ingen farge kommer to ganger.");
  assert.equal(rule(LEVELS[5]), "Finn koden: fire perler på rad. En farge kan komme to ganger.");
  assert.equal(brokenLine([2, 1, 4], [1], 3, 1), "Koden passer ikke med forsøk 2. Hvis koden er blå, rød og gul, ville forsøk 2 fått et annet svar.");
  assert.equal(brokenLine([2, 1, 4], [0, 2], 3, 2), "Koden passer ikke med forsøk 1 og 3. Hvis koden er blå, rød og gul, ville forsøk 3 fått et annet svar.");
  assert.equal(brokenLine([2, 1], [0, 1], 2, 0), "Koden passer ikke med noen av forsøkene. Hvis koden er blå og rød, ville forsøk 1 fått et annet svar.");
  assert.equal(noteLine(6, 2, "nei"), "Kryss: oransje er ikke på plass 3.");
  const s: Step = { clue: 1, how: "ingen-med", facts: [], why: "" };
  assert.equal(whereLine(s, true), "Begynn med forsøk 2. Det sier mest nå.");
});

test("a sentence about a step has no hole in it, and starts and ends as one", () => {
  for (const level of levels) for (const line of OPPGAVER[level]) for (const seed of [1, 2, 3]) {
    const r = LEVELS[level], d = dealt(line, level, rng(seed)), pick = rng(seed);
    let m = blank(r);
    while (written(r, m).includes(0)) {
      const steps = shuffle([...fromNotes(r, m), ...d.clues.flatMap((q, j) => fromClue(r, m, q, j))], pick);
      for (const s of steps) {
        assert.match(s.why, /^\p{Lu}[^!]+\.$/u);
        assert.doesNotMatch(s.why, /undefined|NaN|\s\s|\s[.,]| og og |\. \p{Ll}/u, s.why);
        assert.ok(s.why.length <= 190, `${s.why.length}: ${s.why}`);
        assert.equal(s.clue === null, !!s.look);
      }
      m = write(r, m, steps[0].facts);
    }
  }
});

test("a code she finds is right; one she gave up is not, whatever she had laid", () => {
  for (const level of levels) {
    const q = kode.make(level, rng(4));
    assert.ok(q.kind === "board");
    const d = q.data as Data;
    assert.ok(check(q, q.answer) && !check(q, "0".repeat(d.n)));
    assert.ok(d.clues.every((c) => fits([...q.answer].map(Number), c)));
    assert.ok(!("code" in d), "the answer lies in one place only");
  }
});

test("the picture in the box has every bead of the code in it, whatever the pattern", () => {
  for (const n of [2, 3, 4]) for (const pattern of [0, 1, 2]) {
    const used = new Set<number>();
    for (let ring = 0; ring <= 4; ring++) for (let step = 0; step < Math.max(1, ring); step++) {
      const at = rosette(pattern, n, ring, step);
      assert.ok(at >= 0 && at < n);
      if (step) assert.equal(at, rosette(pattern, n, ring, ring - step), "alike from both ends of a side");
      used.add(at);
    }
    assert.equal(used.size, n);
  }
});

test("a long one she left half done is the one she gets next; a short or a broken one is not", () => {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  try {
    assert.equal(kode.seed!(4, 9), 9);
    const good = { seed: 5, answer: "1234", row: [1, 0, 0, 0], notes: blank(LEVELS[4]) };
    store.set("veggen.spill.kode.4", JSON.stringify(good));
    assert.equal(kode.seed!(4, 9), 5);
    assert.equal(kode.seed!(5, 9), 9);
    for (const bad of ["", "null", "{", '{"seed":5}', JSON.stringify({ ...good, row: [1] }), JSON.stringify({ ...good, notes: { colour: [], cell: [] } })]) { store.set("veggen.spill.kode.4", bad); assert.equal(kode.seed!(4, 9), 9, bad); }
  } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});
