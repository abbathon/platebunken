/**
 * Mål og les av: the drawing and the answer are the same number. Each tip, needle and surface is read
 * back here from the lines and the numbers in the drawing, as she reads it, and never from what the
 * game says it drew.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, gist, ROUND, roundQuestions, rng, type Question } from "./engine.ts";
import { fact, factText } from "./fact.ts";
import { maal } from "./maal.ts";

type Asked = Question & { kind: "type" | "choose" };
const LEVELS = [2, 3, 4, 5, 6, 7];
const made = (level: number, n = 1500): Asked[] => { const r = rng(level * 31 + 5); return Array.from({ length: n }, () => maal.make(level, r) as Asked); };
const ALL = LEVELS.map((level) => ({ level, qs: made(level) }));
const num = (s: string) => Number(s.replace("−", "-").replace(",", ".").replace(/[^\d.-]+$/, ""));
const right = (q: Asked) => num(q.kind === "choose" ? q.choices[q.answer]! : q.answer);
const near = (a: number, b: number, eps = 0.02) => Math.abs(a - b) < eps;

// ── reading a drawing ──
const attr = (tag: string, name: string) => { const m = new RegExp(` ${name}="([^"]*)"`).exec(tag); return m ? m[1]! : ""; };
const tags = (svg: string, name: string) => [...svg.matchAll(new RegExp(`<${name} [^>]*>`, "g"))].map((m) => m[0]);
/** The numbers printed on it, with where they stand. */
const printed = (svg: string, cls: string) => [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" class="([^"]*)">([^<]*)<\/text>/g)].filter((m) => m[3]!.split(" ").includes(cls)).map((m) => ({ x: +m[1]!, y: +m[2]!, s: m[4]! }));
const marksOf = (svg: string) => tags(/<g class="mb-strek">.*?<\/g>/s.exec(svg)![0], "line").map((t) => ({ x1: +attr(t, "x1"), y1: +attr(t, "y1"), x2: +attr(t, "x2"), y2: +attr(t, "y2") }));
/** A straight scale from two of its numbers: from a place to a value. */
const scale = (p: { at: number; v: number }[]) => { const a = p[0]!, b = p.at(-1)!; return (at: number) => a.v + ((at - a.at) / (b.at - a.at)) * (b.v - a.v); };

/** How far a shape goes to the left and the right: every point of its paths, curves walked along, with the width of the line it is drawn with. */
function extent(svg: string): [number, number] {
  let lo = Infinity, hi = -Infinity;
  const add = (x: number, w = 0) => { lo = Math.min(lo, x - w); hi = Math.max(hi, x + w); };
  for (const t of tags(svg, "rect")) { add(+attr(t, "x")); add(+attr(t, "x") + +attr(t, "width")); }
  for (const t of tags(svg, "circle")) add(+attr(t, "cx"), +attr(t, "r"));
  for (const t of tags(svg, "path")) {
    const w = attr(t, "stroke") ? +attr(t, "stroke-width") / 2 : 0;
    let p = [0, 0];
    for (const [, c, rest] of attr(t, "d").matchAll(/([MLCQHVZ])([^MLCQHVZ]*)/g)) {
      const xs = rest!.trim().split(/[\s,]+/).filter(Boolean).map(Number), size = { M: 2, L: 2, C: 6, Q: 4, Z: 0 }[c!];
      assert.ok(size !== undefined, `the test cannot read ${c} in a thing`);
      for (let i = 0; size && i < xs.length; i += size) {
        const q = [p, ...Array.from({ length: size / 2 }, (_, k) => xs.slice(i + 2 * k, i + 2 * k + 2))] as number[][];
        for (let u = 0; u <= 1; u += 0.02) {
          let ps = q.map((z) => z[0]!);
          while (ps.length > 1) ps = ps.slice(1).map((x, k) => ps[k]! + (x - ps[k]!) * u);
          if (c !== "M" || u >= 1 - 1e-9) add(c === "M" ? q[1]![0]! : ps[0]!, w);
        }
        add(q.at(-1)![0]!, w);
        p = q.at(-1)!;
      }
    }
  }
  return [lo, hi];
}

const isRuler = (q: Asked) => q.visual!.includes('class="mb-ting"');
const ruler = (svg: string) => { const at = scale(printed(svg, "mb-tall").map((t) => ({ at: t.x, v: num(t.s) }))), [a, b] = extent(/<g class="mb-ting">(.*?)<\/g>/s.exec(svg)![1]!); return { from: at(a), to: at(b), at }; };

test("the ruler: from end to end of the thing is the answer, and both ends stand at a mark", () => {
  let n = 0, zero = 0;
  for (const { level, qs } of ALL) for (const q of qs) {
    if (!isRuler(q)) continue;
    n++;
    const { from, to, at } = ruler(q.visual!), marks = marksOf(q.visual!).map((m) => at(m.x1)), where = `${level}: ${q.prompt} ${from}–${to} ${right(q)}`;
    assert.ok(near(to - from, right(q)), where);
    for (const end of [from, to]) assert.ok(marks.some((m) => near(m, end)), `at a mark: ${where}`);
    for (const guide of tags(q.visual!, "line").filter((t) => attr(t, "class") === "mb-sikte")) assert.ok([from, to].some((e) => near(at(+attr(guide, "x1")), e)), where);
    if (level < 5) assert.ok(near(from, Math.round(from)) && near(to, Math.round(to)), `whole centimetres: ${where}`);
    if (near(from, 0)) zero++;
    if (level === 6) assert.ok(!near(from, Math.round(from)), where);
  }
  assert.ok(n > 1500, String(n));
  const two = ALL[0]!.qs.filter(isRuler), later = two.filter((q) => !near(ruler(q.visual!).from, 0)).length / two.length;
  assert.ok(later > 0.7 && later < 0.9, `it often does not begin at 0: ${later}`);
  assert.ok(zero > 100);
});

test("the ruler: the number at the tip, and the marks counted, are always among the choices", () => {
  let n = 0;
  for (const { level, qs } of ALL) for (const q of qs) {
    if (!isRuler(q) || q.kind !== "choose") continue;
    n++;
    const { from, to } = ruler(q.visual!), has = (x: number) => q.choices.some((c) => near(num(c), x));
    if (!near(from, 0)) assert.ok(has(to), `${q.prompt} ${q.choices}`);
    if (level < 5) assert.ok(has(to - from + 1), `${q.prompt} ${q.choices}`);
  }
  assert.ok(n > 400, String(n));
});

test("the scale: the needle points at the answer, on a mark, and the numbers are the dial's own", () => {
  let n = 0;
  for (const { level, qs } of ALL) for (const q of qs) {
    const turn = /<g class="mb-naal" transform="rotate\(([-\d.]+) 230 312\)">/.exec(q.visual!);
    if (!turn) continue;
    n++;
    // Where the numbers stand on the dial, as a turn from straight up.
    const deg = (x: number, y: number) => (Math.atan2(x - 230, 312 - y) * 180) / Math.PI;
    const nums = printed(q.visual!, "mb-tall--skive").map((t) => ({ at: deg(t.x, t.y), v: num(t.s) })), at = scale(nums), max = nums.at(-1)!.v;
    for (const p of nums) assert.ok(near(at(p.at), p.v, max / 500), "the numbers are evenly round");
    const v = at(+turn[1]!), marks = marksOf(q.visual!).map((m) => at(deg(m.x1, m.y1)));
    assert.ok(marks.some((m) => near(m, v, max / 500)), `on a mark: ${q.prompt} ${v}`);
    const need = /Du skal ha (\d) kilo/.exec(q.prompt), kg = max <= 10, want = need ? +need[1]! * 1000 - (kg ? v * 1000 : v) : kg && /gram/.test(q.prompt) ? v * 1000 : v;
    assert.ok(near(want, right(q), max / 500 * (kg && /gram/.test(q.prompt) ? 1000 : 1)), `${level}: ${q.prompt} ${v} ${right(q)}`);
    const each = /et merke for hver (\d+) gram/.exec(q.prompt);
    if (each) assert.equal(marks.length - 1, max / +each[1]!, "the prompt says what a mark is worth");
  }
  assert.ok(n > 1200, String(n));
});

test("the jug: the surface stands at the answer, or at what is there before some is missing, added or drunk", () => {
  let n = 0;
  for (const { level, qs } of ALL) for (const q of qs) {
    const d = /<path d="M106 ([\d.]+)H306[^"]*" fill="[^"]*" class="mb-vaeske"/.exec(q.visual!);
    if (!d) continue;
    n++;
    const nums = printed(q.visual!, "mb-tall").map((t) => ({ at: t.y, v: t.s === "1 liter" ? 10 : num(t.s) })), at = scale(nums), v = at(+d[1]!);
    assert.ok(marksOf(q.visual!).some((m) => near(at(m.y1), v)), `at a mark: ${q.prompt} ${v}`);
    const more = /Du heller i (\d) desiliter/.exec(q.prompt), less = /Du drikker ([\d,]+) desiliter/.exec(q.prompt);
    const want = /mangler\?$/.test(q.prompt) ? 10 - v : more ? v + +more[1]! : less ? v - num(less[1]!) : /Hvor mange liter/.test(q.prompt) ? v / 10 : v;
    assert.ok(near(want, right(q)) && want > 0 && want <= 10, `${level}: ${q.prompt} ${v} ${right(q)}`);
  }
  assert.ok(n > 900, String(n));
});

test("the thermometer: the top of the red is the temperature, and two of them give the difference", () => {
  let n = 0, over = 0;
  for (const { level, qs } of ALL) for (const q of qs) {
    const each = q.visual!.split('<g class="mb-maaler">').slice(1);
    if (!each.length) continue;
    n++;
    const vs = each.map((m) => {
      const at = scale(printed(m, "mb-tall").map((t) => ({ at: t.y, v: num(t.s) }))), v = at(+attr(/<rect [^>]*class="mb-soyle"\/>/.exec(m)![0], "y"));
      assert.ok(marksOf(m).some((x) => near(at(x.y1), v)), `at a mark: ${q.prompt} ${v}`);
      return Math.round(v);
    });
    const change = /blir det (\d+) grader (varmere|kaldere)/.exec(q.prompt), warmer = /varmere/.test(q.prompt);
    const want = change ? vs[0]! + (warmer ? 1 : -1) * +change[1]! : vs.length === 2 ? (vs[1]! - vs[0]!) * (warmer ? 1 : -1) : vs[0]!;
    assert.equal(right(q), want, `${level}: ${q.prompt} ${vs}`);
    assert.ok(Math.abs(want) > 1, `«1 grader» is no Norwegian: ${q.prompt} ${want}`);
    if (level === 7) { assert.ok(vs.some((v) => v < 0) || want < 0, `7. trinn is about below zero: ${q.prompt} ${vs} ${want}`); if (vs.length === 2 && vs[0]! * vs[1]! < 0) over++; }
    else assert.ok(vs.every((v) => v > 0) && want > 0);
  }
  assert.ok(n > 1500 && over > 200, `${n} ${over}`);
});

test("the plank: what is left is as long as the drawing says, and the metres are right", () => {
  let n = 0;
  for (const { qs } of ALL) for (const q of qs) {
    const m = /^En planke er ([\d,]+) meter lang\. Du sager av (\d+) cm/.exec(q.prompt);
    if (!m) continue;
    n++;
    const wood = (cls: string) => { const t = tags(new RegExp(`<g class="${cls}">.*?</g>`, "s").exec(q.visual!)![0], "rect")[0]!; return +attr(t, "width"); };
    const left = wood("mb-planke"), off = wood("mb-kapp"), hel = Math.round(num(m[1]!) * 100);
    assert.equal(right(q), hel - +m[2]!, q.prompt);
    assert.ok(Math.abs(left / (left + off) - right(q) / hel) < 0.003, `${q.prompt} ${left} ${off}`);
  }
  assert.ok(n > 200, String(n));
});

test("every level has clearly more than 40 different questions, and a round has ten that are not alike", () => {
  for (const { level, qs } of ALL) {
    assert.ok(new Set(qs.map(gist)).size >= 80, `${level}: ${new Set(qs.map(gist)).size}`);
    for (let seed = 1; seed <= 60; seed++) {
      const round = roundQuestions(maal, level, seed);
      assert.equal(round.length, ROUND);
      assert.equal(new Set(round.map(gist)).size, ROUND);
      // Three kinds of thing in every round, and none of them more than six of the ten.
      const kinds = new Map<string, number>();
      for (const q of round) { const k = q.about!.split(" ")[0]!; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
      assert.ok(kinds.size >= 3 && Math.max(...kinds.values()) <= 6, `${level} ${seed}: ${[...kinds]}`);
      assert.deepEqual(roundQuestions(maal, level, seed), round, "the same seed gives the same round");
    }
  }
});

test("the same drawing with another thing on it is the same question", () => {
  const by = new Map<string, Asked[]>();
  for (const q of ALL[0]!.qs) if (isRuler(q)) by.set(gist(q), [...(by.get(gist(q)) ?? []), q]);
  for (const qs of by.values()) assert.equal(new Set(qs.map((q) => { const { from, to } = ruler(q.visual!); return `${Math.round(from)} ${Math.round(to)}`; })).size, 1);
  assert.ok([...by.values()].some((qs) => new Set(qs.map((q) => q.prompt)).size > 1), "a pencil and a leaf from 3 to 11 are one question");
});

test("choices: four, in the same unit, and never a number that is another choice's key", () => {
  for (const { level, qs } of ALL) for (const q of qs) {
    assert.ok(check(q, q.answer), q.prompt);
    if (q.kind !== "choose") { assert.ok(q.unit && check(q, `${q.answer} ${q.unit}`), q.prompt); continue; }
    assert.equal(new Set(q.choices).size, 4, q.choices.join());
    assert.equal(new Set(q.choices.map((c) => c.replace(/^[−\d,]+ /, ""))).size, 1);
    for (const c of q.choices) assert.ok(!/^[1-4] /.test(c) && num(c) !== 0, `${level}: ${q.prompt} ${q.choices}`);
  }
  const share = ALL.map(({ qs }) => qs.filter((q) => q.kind === "choose").length / qs.length);
  for (const s of share) assert.ok(s > 0.15 && s < 0.5, share.join());
});

test("a number below zero may be written with either minus, and the box says how", () => {
  const q = ALL[5]!.qs.find((x) => x.kind === "type" && right(x) === -7)! as Asked;
  assert.ok(check(q, "-7") && check(q, "−7") && check(q, "-7 grader") && !check(q, "7"));
  assert.equal(q.hint, "Er det under 0, skriver du minus foran tallet");
});

test("the words: right Norwegian, the reason is short, and the finished fact is a whole sentence or a sum", () => {
  for (const { qs } of ALL) for (const q of qs) {
    assert.match(q.prompt, /^[A-ZÆØÅ].*[?.]$/);
    assert.doesNotMatch(q.prompt + q.why, /\b1 (merker|grader|mellomrom til)\b|undefined|NaN|\d\.\d|-\d/, `${q.prompt} ${q.why}`);
    assert.ok(q.why && q.why.length <= 100, `${q.why}`);
    assert.ok(!/Hvor lang er bladet|Hvor langt er (?!bladet)/.test(q.prompt), q.prompt);
    const f = factText(q), [, a] = fact(q);
    assert.ok(near(num(a), right(q)) && f.length > a.length, f);
    assert.match(a, /\d (cm|g|kg|dl|liter|grader)$/, f);
  }
  const says = (level: number, re: RegExp) => { const q = ALL[level - 2]!.qs.find((x) => re.test(x.prompt))!; return factText(q); };
  assert.match(says(2, /blyanten/), /^Blyanten er \d+ cm$/);
  assert.match(says(2, /termometeret/), /^Termometeret viser \d+ grader$/);
  assert.match(says(2, /katten/), /^Katten veier [3-6] kg$/);
  assert.match(says(3, /Hvor mange gram mel/), /^Det er \d+ g mel i skåla$/);
  assert.match(says(4, /1 liter melk/), /^Det mangler \d dl melk på 1 liter$/);
  assert.match(says(6, /planke/), /^\d,\d m − \d+ cm = \d+ cm$/);
  assert.match(says(7, /ved sjøen/), /^Det er \d+ grader varmere ved sjøen$/);
  assert.match(says(7, /I natt blir det/), /^\d+ grader kaldere: da er det −?\d+ grader$/);
});

test("what explains the drawing waits for her answer, and the picture's name does not give it away", () => {
  for (const { qs } of ALL) for (const q of qs) {
    assert.match(q.visual!, /class="(mb-bue )?mb-svar"/, q.prompt);
    const label = /aria-label="([^"]*)"/.exec(q.visual!)![1]!;
    assert.ok(label.length > 10);
    if (!/Tallene går fra|planke/.test(label)) assert.doesNotMatch(label, /\d/, label);
  }
});
