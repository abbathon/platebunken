/**
 * Lesedetektiven: every text and every question (lesetekster.ts), and the rounds made of them
 * (les.ts). What a machine can check of a text; that it is good to read, a person must say.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, gist, ROUND, roundQuestions, type Question } from "./engine.ts";
import { GAMES } from "./games.ts";
import { factText } from "./fact.ts";
import { les, parts } from "./les.ts";
import { TEKSTER, type Ask } from "./lesetekster.ts";
import { buildRound, onceMore } from "./round.ts";

const LENGTH = { 2: [40, 60], 3: [60, 100], 4: [100, 160], 5: [140, 220] } as const;
const words = (s: string) => s.match(/[\p{L}\d][\p{L}\d.:–-]*/gu) ?? [];
const ASKS = TEKSTER.flatMap((t) => t.asks.map((a) => ({ t, a, name: `${t.id}: ${a.q}` })));
const choices = (a: Ask): string[] => ("order" in a ? [...a.order] : [a.right, ...a.wrong]);
const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

test("six texts a level or more, each as long as its level reads, and none with another's name", () => {
  assert.equal(new Set(TEKSTER.map((t) => t.id)).size, TEKSTER.length);
  assert.equal(new Set(TEKSTER.map((t) => t.title)).size, TEKSTER.length);
  for (const level of les.levels as (2 | 3 | 4 | 5)[]) {
    const of = TEKSTER.filter((t) => t.level === level), [lo, hi] = LENGTH[level];
    assert.ok(of.length >= 6, `${level}: ${of.length} texts`);
    for (const t of of) { const n = words(parts(t).join(" ")).length; assert.ok(n >= lo && n <= hi, `${t.id}: ${n} words, ${lo}–${hi} at ${level}`); }
  }
});

test("a text has enough questions, no question stands under two texts, and some of them ask for more than finding", () => {
  assert.equal(new Set(ASKS.map((x) => x.a.q)).size, ASKS.length);
  for (const t of TEKSTER) {
    assert.ok(t.asks.length >= (t.level < 4 ? 3 : 4), t.id);
    assert.ok(t.asks.some((a) => a.type === "tenk" || a.type === "hvorfor"), t.id);
  }
  for (const type of ["finn", "tenk", "hvorfor", "gjør"]) assert.ok(ASKS.filter((x) => x.a.type === type).length >= 10, type);
});

test("the choices are four different ones, told apart also without capitals and signs, and an order is at least three steps", () => {
  const bare = (s: string) => s.toLocaleLowerCase("nb").replace(/[^\p{L}\d]+/gu, " ").trim();
  for (const { a, name } of ASKS) {
    const all = choices(a);
    assert.equal(new Set(all.map(bare)).size, all.length, name);
    for (const c of all) { assert.ok(c.trim() === c && c && !/[.!]$/.test(c), `${name}: ${c}`); assert.ok(!/^\d+$/.test(c), `${name}: a bare number is taken for a key`); }
    if ("order" in a) { assert.ok(all.length >= 3 && all.length <= 4 && all.some((x) => x.includes(" ")), name); assert.equal(a.type, "gjør", name); }
    else { assert.equal(all.length, 4, name); assert.equal(!!a.pics, a.type === "gjør", name); if (a.pics) assert.equal(new Set(a.pics).size, 4, `${name}: four different drawings`); }
  }
});

test("what is marked are whole sentences that stand in the text once; working it out from two places marks them or says why", () => {
  for (const { t, a, name } of ASKS) {
    assert.ok(a.mark.length >= 1 && new Set(a.mark).size === a.mark.length, name);
    for (const m of a.mark) {
      const at = parts(t).filter((p) => p.includes(m));
      assert.equal(at.length, 1, `${name}: «${m}» stands in ${at.length} places`);
      const i = at[0].indexOf(m), before = at[0].slice(0, i), after = at[0].slice(i + m.length);
      assert.equal(at[0].indexOf(m, i + 1), -1, `${name}: once`);
      assert.ok(before === "" || /[.!?:»…] $/.test(before), `${name}: «${m}» starts a sentence`);
      assert.ok(after === "" || (/[.!?:»…]$/.test(m) && /^ /.test(after)), `${name}: «${m}» ends one`);
    }
    if ("order" in a) assert.ok(a.mark.length >= 2, name);
  }
});

test("the right answer is not known by its length", () => {
  const four = ASKS.flatMap(({ a }) => ("order" in a || a.pics ? [] : [a])), len = four.map((a) => a.wrong.filter((w) => w.length >= a.right.length).length);
  assert.ok(len.filter((n) => n === 0).length / four.length < 0.4, `longest: ${len.filter((n) => n === 0).length} of ${four.length}`);
  assert.ok(len.filter((n) => n === 3).length / four.length < 0.4, `shortest: ${len.filter((n) => n === 3).length} of ${four.length}`);
});

test("signs as Norwegian has them: «» for speech, a dash for spans, no double spaces, and nothing left over", () => {
  for (const t of TEKSTER) for (const s of [t.title, ...parts(t), ...t.asks.flatMap((a) => [a.q, a.why ?? "", ...choices(a), ...a.mark])]) {
    assert.doesNotMatch(s, /["“”'’]| {2}|\.\.|TODO|[<>&]|\d-\d/, `${t.id}: ${s}`);
    if (parts(t).includes(s)) assert.equal(s.split("«").length, s.split("»").length, `${t.id}: ${s}`);
  }
});

const rounds = (level: number) => Array.from({ length: 200 }, (_, s) => roundQuestions(les, level, s * 7919 + 1));
const textOf = (q: Question) => q.about!.split(":")[0];

test("a round is ten answers about three or four texts, one text after another, and no text or question twice", () => {
  assert.ok(GAMES.includes(les), "it is on her wall");
  for (const level of les.levels) for (const qs of rounds(level)) {
    assert.equal(qs.length, ROUND);
    const runs = qs.map(textOf).filter((id, i, all) => id !== all[i - 1]);
    assert.equal(new Set(runs).size, runs.length, `${level}: ${runs}`);
    assert.equal(runs.length, level < 4 ? 4 : 3);
    assert.equal(new Set(qs.map(gist)).size, ROUND);
    for (const id of runs) assert.ok(qs.some((q) => textOf(q) === id && TEKSTER.find((t) => t.id === id)!.asks[Number(q.about!.split(":")[1])].type !== "finn"), `${id}: more than finding`);
    for (const k of [0, 1, 2, 3]) assert.ok(qs.filter((q) => q.kind === "choose" && q.answer === k).length <= 3, "the keys take turns");
  }
});

test("what she sees is what was written: the text whole, the right answer right, and its drawing with it", () => {
  const had = new Set<string>();
  for (const level of les.levels) for (const q of rounds(level).flat()) {
    const t = TEKSTER.find((x) => x.id === textOf(q))!, a = t.asks[Number(q.about!.split(":")[1])];
    had.add(q.about!);
    for (const p of parts(t)) for (const cell of p.split(" | ")) assert.ok(plain(q.visual!).includes(cell), `${t.id}: ${cell}`);
    assert.equal(q.visual!.split("sp-mark").length - 1, a.mark.length, `${q.about}: each mark is drawn`);
    assert.ok(q.why, "and a line says where to look");
    if ("order" in a) { assert.ok(q.kind === "order" && check(q, [...a.order]) && !check(q, q.items)); continue; }
    assert.ok(q.kind === "choose" && check(q, q.choices.indexOf(a.right)) && q.choices.filter((_, k) => check(q, k)).length === 1, q.about);
    if (q.kind === "choose" && a.pics) assert.deepEqual(q.choices.map((c) => a.pics!.indexOf(q.pics![c])), q.choices.map((c) => choices(a).indexOf(c)), q.about);
  }
  assert.equal(had.size, ASKS.length, "every question comes up");
});

test("the next round at a level has none of the texts of the last one", () => {
  const kept = new Map<string, string>(), g = globalThis as { localStorage?: unknown }, was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(g, "localStorage", { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) } });
  try {
    for (const level of les.levels) {
      let last: string[] = [];
      for (let first = 1; first < 40; first++) {
        const now = [...new Set(roundQuestions(les, level, les.seed!(level, first * 104729)).map(textOf))];
        assert.deepEqual(now.filter((id) => last.includes(id)), [], `${level}`);
        last = now;
      }
    }
  } finally { if (was) Object.defineProperty(g, "localStorage", was); else delete g.localStorage; }
});

test("in the parent's week a missed question reads as one: the question with its answer, or the steps in order", () => {
  for (const level of les.levels) for (let seed = 1; seed <= 40; seed++) for (const q of roundQuestions(les, level, seed)) {
    const said = factText(q);
    if (q.kind === "order") assert.equal(said, q.answer.join(" → "));
    else if (q.kind === "choose") assert.equal(said, `${q.prompt} ${q.choices[q.answer]}`);
  }
});

test("asked once more, a drawing still belongs to its words", () => {
  let drawn = 0;
  for (const level of les.levels) for (let seed = 1; seed <= 20; seed++) {
    for (const { q } of onceMore(buildRound(les, level, seed).qs, seed + 1)) {
      if (q.kind !== "choose" || !q.pics) continue;
      drawn++;
      assert.deepEqual(Object.keys(q.pics).sort(), [...q.choices].sort());
    }
  }
  assert.ok(drawn > 10);
});
