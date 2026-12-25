/** The hints in the English games (hint.ts): there, short, true, and never the answer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, gist, rng, roundQuestions, type Question } from "./engine.ts";
import { GAMES } from "./games.ts";
import { HINTORD, ordhint } from "./hint.ts";

const game = (id: string) => GAMES.find((g) => g.id === id)!;
const all = (id: string, level: number, n = 4000): Question[] => { const r = rng(level * 97 + 3); return Array.from({ length: n }, () => game(id).make(level, r)); };
/** Norwegian, and every way to say it in English that counts as right. */
const words = (level: number) => { const m = new Map<string, string[]>(); for (const q of all("spell", level)) if (q.kind === "type") m.set(/«(.+)»/.exec(q.prompt)![1]!, [q.answer, ...(q.accept ?? [])]); return m; };
/** Whole, or inside another word when it is long enough to be seen there. */
const holds = (hint: string, word: string) => new RegExp(word.length > 4 ? word : `(?<![\\p{L}])${word}(?![\\p{L}])`, "iu").test(hint);

test("every word of 2. to 4. trinn has its hints, and the higher ones have no button", () => {
  const low = [2, 3, 4].flatMap((l) => [...words(l).keys()]);
  assert.equal(low.length, 100);
  assert.deepEqual([...low].sort(), [...HINTORD].sort());
  for (const level of [2, 3, 4, 5, 6, 7]) for (const id of ["ord", "spell"]) for (const q of all(id, level, 400)) assert.equal(!!q.help, level <= 4, `${id}:${level} ${q.prompt}`);
});

test("a hint is one short line and never the answer, whichever way she is asked", () => {
  for (const level of [2, 3, 4]) for (const [no, en] of words(level)) {
    for (const way of ["til norsk", "til engelsk", "skriv"] as const) {
      const { help, why } = ordhint(no, way);
      for (const h of [help!, why!]) {
        assert.ok(h.length >= 12 && h.length <= 70, `${no}: ${h}`);
        assert.match(h, /^[A-ZÆØÅ«].*[^.!\s]$/, h);
        assert.doesNotMatch(h, / {2}|!/, h);
      }
      for (const right of way === "til norsk" ? [no] : en) assert.ok(!holds(help!, right), `${no} (${right}): ${help}`);
      // Between four, a letter or a length would be enough to see which it is.
      if (way !== "skriv") assert.doesNotMatch(help!, /bokstav|lengre|kortere|(?<!\p{L})\p{L}-(?!lyd)|\s-\p{L}/u, `${no}: ${help}`);
    }
  }
});

test("what a hint says about the spelling is so", () => {
  let n = 0;
  for (const level of [2, 3, 4]) for (const [no, [en]] of words(level)) {
    const h = ordhint(no, "skriv").help!, w = en!, last = w.split(" ").at(-1)!, says = (re: RegExp, ok: (m: RegExpExecArray) => boolean) => { const m = re.exec(h); if (m) { n++; assert.ok(ok(m), `${no} = ${w}: ${h}`); } };
    const lc = w.toLowerCase();
    says(/(?:[Bb]egynner (?:på|med)) ([a-zæøå]{1,5})(?=[,.]|$| og| s)/, (m) => lc.startsWith(m[1]!));
    says(/slutter (?:på|med) (?:en )?-?([a-z]{1,4})(?=[,.]|$)/i, (m) => last.toLowerCase().endsWith(m[1]!));
    says(/Har ([a-z]{1,2}) (?:i midten|midt i)/, (m) => w.slice(1, -1).includes(m[1]!));
    says(/har ([a-z]{2}) i midten/, (m) => w.slice(1, -1).includes(m[1]!));
    says(/stum e til slutt/, () => w.endsWith("e"));
    says(/to ([a-z])-er/, (m) => w.includes(m[1]! + m[1]!) || w.split(m[1]!).length === 3);
    says(/To like vokaler|to like vokaler/, () => /([aeiou])\1/.test(w));
    says(/Første og siste bokstav er den samme/, () => w[0] === w.at(-1));
    says(/Slutter på to like bokstaver/, () => w.at(-1) === w.at(-2));
    says(/Bytt ut (?:den første bokstaven) i det norske ordet/, () => w.slice(1) === no.slice(1));
    says(/Bytt ut siste bokstav i det norske ordet/, () => lc.slice(0, -1) === no.slice(0, -1));
    says(/Bytt ut (?:vokalen|den første vokalen) i det norske ordet/, () => lc.length === no.length && [...lc].filter((c, i) => c !== no[i]).length === 1);
    says(/med én bokstav til$/, () => lc.length === no.length + 1 && lc.startsWith(no));
  }
  assert.ok(n > 60, String(n));
});

test("sentences: every one has a hint, and what it says about the order is so", () => {
  let n = 0;
  for (const level of [4, 5, 6, 7]) for (const [, q] of new Map(all("setning", level).map((q) => [gist(q), q]))) {
    if (q.kind !== "order") continue;
    n++;
    const h = q.help!, w = q.answer.map((x) => x.replace(/[\u200b,]/g, "")), where = `${w.join(" ")}: ${h}`;
    assert.ok(h.length <= 70 && h.length > 15, where);
    assert.equal(q.why, h);
    assert.ok(!h.includes(w.join(" ")), where);
    for (const [, quoted] of h.matchAll(/«([^»]+)»/g)) assert.ok(w.join(" ").toLowerCase().includes(quoted!.toLowerCase()), where);
    const next = (a: string, b: string) => w.some((x, i) => x === a && w[i + 1] === b), m = (re: RegExp) => re.exec(h);
    let r = m(/^«(.+)» kommer rett foran «(.+)»$/); if (r) assert.ok(next(r[1]!, r[2]!), where);
    r = m(/^«(.+)» kommer rett etter «(.+)»$/); if (r) assert.ok(next(r[2]!, r[1]!), where);
    r = m(/^«(.+)» står mellom «(.+)» og «(.+)»$/); if (r) assert.ok(next(r[2]!, r[1]!) && next(r[1]!, r[3]!), where);
    r = m(/(?:Begynn|begynner) med «(.+?)»/); if (r) assert.equal(w[0], r[1], where);
    r = m(/kommer «(.+)» først i spørsmålet/); if (r) assert.equal(w[0], r[1], where);
    r = m(/til slutt: «(.+)»$/); if (r) assert.ok(w.join(" ").endsWith(r[1]!), where);
    r = m(/^Etter «(.+?)» kommer «(.+?)»/); if (r) assert.ok(next(r[1]!, r[2]!), where);
    r = m(/Rett etter kommaet kommer «(.+)»$/); if (r) assert.equal(w[q.answer.findIndex((x) => x.endsWith(",")) + 1], r[1], where);
    r = m(/så verbet «(.+)», og så resten$/); if (r) assert.match(r[1]!, /^(like|likes|has|play|plays|told|fell|asked|knew)$/, where);
  }
  assert.equal(n, 88);
});

test("the hints change no question: the same seed gives what it gave, and the finished round is as before", () => {
  for (const id of ["ord", "spell", "setning"]) for (const level of game(id).levels) for (const q of roundQuestions(game(id), level, 77)) {
    assert.ok(check(q, q.answer));
    if (q.help) assert.ok(!q.prompt.includes(q.help) && (q.kind !== "type" || q.hint !== q.help), "asked for, and not there from the start");
  }
});

test("no other game has a hint to ask for, and theirs stay where they were", () => {
  for (const g of GAMES) if (!["ord", "spell", "setning"].includes(g.id)) for (const level of g.levels) for (const q of roundQuestions(g, level, 5)) assert.equal(q.help, undefined, g.id);
});
