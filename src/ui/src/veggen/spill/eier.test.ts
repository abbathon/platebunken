/**
 * Hvem eier hva?: every board has one answer, needs every sentence and no guess, proved here by trying all answers with a
 * reading of the clues of its own; the words say what the clue means; and the help says only what is true.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, rng, roundQuestions } from "./engine.ts";
import { AV_SEG_SELV, brudd, eier, fasit, feil, hvor, hvorfor, JA, linje, NEI, synlig, TOM } from "./eier.ts";
import { emne, emner, historie, lag, LEVELS, NAVN, SMAL, TRINN, type Brett } from "./eierbrett.ts";
import { answers, colsOf, dybde, goesWith, groupOf, nextStep, sier, solvable, type Rel, type Utsagn } from "./eierlogikk.ts";
import { kolonne, RAD, si, SLAG, type Historie } from "./eierspraak.ts";
import { portrett, scene } from "./eierbilder.ts";
import { bilde } from "./eierting.ts";

const STEPS = LEVELS.flatMap((level) => TRINN[level].map((_, step) => ({ level, step })));
/** Boards to try, the same every time; the biggest are fewer, for each of them is 1.7 million answers. */
const boards = (level: number, step: number, many = level === 4 ? 8 : 80): Brett[] => Array.from({ length: many }, (_, s) => lag(level, step, rng(1 + s * 7919 + level * 13 + step)));

// ── a reading of the clues that shares nothing with the game's ──────
/** Is the statement true, when column c is in row[c]? Said in plain words, once more. */
function sant(u: Utsagn, row: readonly number[], n: number): boolean {
  const at = (x: number) => (x < 0 ? -1 - x : row[x]), [a, b, c] = u.e.map(at), edge = a === 0 || a === n - 1;
  switch (u.k) {
    case "er": case "ende": return a === b;
    case "ikke": case "ikkeEnde": return a !== b;
    case "verken": case "verkenS": return a !== b && a !== c;
    case "enten": case "entenS": return a === b || a === c;
    case "egen": return !u.ut!.some((x) => at(x) === a);
    case "venstre": return a + 1 === b;
    case "foran": return a < b;
    case "ved": return a - b === 1 || b - a === 1;
    case "skilt": return a - b !== 1 && b - a !== 1;
    case "mellom": return (b === a - 1 && c === a + 1) || (c === a - 1 && b === a + 1);
    case "ytterst": return edge;
    case "innerst": return !edge;
  }
}
const orders = (n: number): number[][] => (n === 0 ? [[]] : orders(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
/** Every answer there could be, one at a time. */
function every(n: number, g: number, see: (row: number[]) => void): void {
  const all = orders(n), row: number[] = Array(n * g).fill(0);
  const fill = (k: number) => { if (k === g) return see(row); for (const p of all) { for (let i = 0; i < n; i++) row[k * n + i] = p[i]; fill(k + 1); } };
  fill(0);
}

test("every board has exactly one answer, and without any one of its sentences it has more", () => {
  for (const { level, step } of STEPS) for (const b of boards(level, step)) {
    const { n, g } = b.form, needed = new Set<number>(), found: string[] = [];
    every(n, g, (row) => {
      let broken = -1, many = 0;
      for (let i = 0; i < b.clues.length && many < 2; i++) if (!sant(b.clues[i], row, n)) { broken = i; many++; }
      if (!many) found.push(row.join("")); else if (many === 1) needed.add(broken);
    });
    assert.deepEqual(found, [b.row.join("")], b.tekst.join(" "));
    assert.equal(needed.size, b.clues.length, `every sentence is needed: ${b.tekst.join(" ")}`);
  }
});

test("the game's own reading of a clue is the same as this one", () => {
  for (const { level, step } of STEPS.filter((s) => s.level < 4)) for (const b of boards(level, step, 30)) {
    const f = b.form;
    for (const u of b.clues) {
      const s = sier(f, u);
      every(f.n, f.g, (row) => assert.equal(s.en.every(([c, m]) => m & (1 << row[c])) && s.to.every(([x, y, rel]) => !!(goesWith(rel, 1 << row[y], f.n) & (1 << row[x]))), sant(u, row, f.n), JSON.stringify(u)));
    }
    const all = b.clues.map((u) => sier(f, u));
    assert.ok(solvable(f, all));
    assert.equal(answers(f, all), 1);
    assert.equal(answers(f, all.slice(1)), 2);
  }
  for (const rel of ["samme", "ulik", "venstre", "ved", "skilt", "foran", "to"] as Rel[]) for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
    assert.equal(!!(goesWith(rel, 1 << y, 5) & (1 << x)), !!(goesWith(rel, 1 << x, 5, true) & (1 << y)), `${rel} ${x} ${y}: the same from both sides`);
  }
});

// ── the help ────────────────────────────────────────────────────────
/** Marks a step in, as her fingers would. */
const take = (b: Brett, mine: number[], cells: readonly number[], ja: boolean) => { for (const x of cells) mine[x] = ja ? JA : NEI; };
const plain = (v: readonly number[]) => v.map((x) => (x === AV_SEG_SELV ? NEI : x));

test("no guessing: the help always has something to show, it is true, and it leads to the end", () => {
  const said = new Set<string>();
  for (const { level, step } of STEPS) for (const [k, b] of boards(level, step, level === 4 ? 20 : 50).entries()) {
    const f = b.form, w = f.n * f.g, h = historie(b), all = b.clues.map((u) => sier(f, u)), right = fasit(f, b.row), r = rng(k + 1), mine = Array<number>(f.n * w).fill(TOM);
    for (let turn = 0; mine.filter((v) => v === JA).length < w; turn++) {
      assert.ok(turn < 120);
      const s = nextStep(f, plain(synlig(f, mine)), all);
      assert.ok(s, b.tekst.join(" "));
      for (const x of s.cells) { assert.equal(right[x] === JA, s.ja, b.tekst.join(" ")); assert.equal(synlig(f, mine)[x], TOM, "it is something new"); }
      const why = hvorfor(f, h, b, s), where = hvor(f, h, s, false);
      said.add(s.how + s.ja);
      for (const t of [why, where]) assert.match(t, /^[«A-ZÆØÅ].*\.$/);
      for (const t of [why, where]) assert.doesNotMatch(t, /undefined|null|NaN|  |«»|!/);
      assert.equal(/ja (der|på|i|hos)|det ja/.test(why) && !/er det nei|være nei|kan ikke/.test(why), s.ja, why);
      // Now and then she does something else that is right, and the help has to go on from there.
      if (r.next() < 0.3) { const free = mine.flatMap((v, x) => (v === TOM && synlig(f, mine)[x] === TOM ? [x] : [])), x = r.pick(free); take(b, mine, [x], right[x] === JA); }
      else take(b, mine, s.cells, s.ja);
    }
    assert.deepEqual(mine.map((v) => v === JA), right.map((v) => v === JA));
    assert.equal(nextStep(f, plain(synlig(f, mine)), all), null);
  }
  for (const how of ["kolonnetrue", "radtrue", "retttrue", "rettfalse", "medtrue", "medfalse", "ikkeMedfalse", "nabotrue", "nabofalse", "ingenfalse"]) assert.ok(said.has(how), `${how}: ${[...said].join(" ")}`);
});

test("what the help says follows from that one sentence and what is marked, and from nothing else", () => {
  for (const { level, step } of STEPS.filter((s) => s.level < 4)) for (const b of boards(level, step, 25)) {
    const f = b.form, w = f.n * f.g, all = b.clues.map((u) => sier(f, u)), mine = Array<number>(f.n * w).fill(TOM);
    for (let s = nextStep(f, plain(synlig(f, mine)), all); s; s = nextStep(f, plain(synlig(f, mine)), all)) {
      const vis = synlig(f, mine);
      every(f.n, f.g, (row) => {
        if (vis.some((v, x) => v !== TOM && (v === JA) !== (row[x % w] === Math.floor(x / w)))) return;
        if (s!.clue >= 0 && !sant(b.clues[s!.clue], row, f.n)) return;
        for (const x of s!.cells) assert.equal(row[x % w] === Math.floor(x / w), s!.ja, `${b.tekst[s!.clue] ?? "the table"} → ${hvorfor(f, historie(b), b, s!)}`);
      });
      take(b, mine, s.cells, s.ja);
    }
  }
});

test("a sentence is never called broken while all she has marked is right, and always when the full table is wrong", () => {
  for (const { level, step } of STEPS) for (const [k, b] of boards(level, step, level === 4 ? 20 : 50).entries()) {
    const f = b.form, w = f.n * f.g, all = b.clues.map((u) => sier(f, u)), right = fasit(f, b.row), r = rng(k + 5);
    for (let t = 0; t < 12; t++) {
      const some = right.map((v) => (r.next() < t / 12 ? (v === JA ? JA : NEI) : TOM));
      assert.deepEqual(brudd(f, synlig(f, some), all), { linje: null, setninger: [] }, b.tekst.join(" "));
    }
    // Two columns of the same kind change places.
    const g = r.int(0, f.g - 1), [p, q] = colsOf(f, g), row = [...b.row];
    [row[p], row[q]] = [row[q], row[p]];
    const no = brudd(f, synlig(f, fasit(f, row)), all);
    assert.ok(no.setninger.length > 0);
    assert.deepEqual(no.setninger, b.clues.flatMap((u, i) => (sant(u, row, f.n) ? [] : [i])));
    const none = Array<number>(f.n * w).fill(TOM);
    for (let c = 0; c < f.n; c++) none[c] = NEI;
    assert.deepEqual(brudd(f, synlig(f, none), all).linje, { rad: 0, g: 0 });
    const col = Array<number>(f.n * w).fill(TOM);
    for (let q2 = 0; q2 < f.n; q2++) col[q2 * w] = NEI;
    assert.deepEqual(brudd(f, synlig(f, col), all).linje, { kol: 0 });
  }
});

test("a wrong mark and the sentence it does not go with: the two really cannot both be, and a right one is never blamed", () => {
  let pairs = 0;
  for (const { level, step } of STEPS.filter((s) => s.level < 4)) for (const [k, b] of boards(level, step, 40).entries()) {
    const f = b.form, w = f.n * f.g, all = b.clues.map((u) => sier(f, u)), right = fasit(f, b.row), r = rng(k + 9), ja = (x: number) => right[x] === JA;
    const mine: number[] = right.map((_, x) => (r.next() < 0.35 && !ja(x) ? NEI : TOM));
    assert.equal(feil(f, mine, right, all, [0]), null);
    const x = r.pick(right.flatMap((_, y) => (ja(y) || mine[y] ? [] : [y])).concat(right.flatMap((_, y) => (ja(y) ? [y] : []))));
    mine[x] = ja(x) ? NEI : JA;
    const no = feil(f, mine, right, all, [x]);
    assert.equal(no?.rute, x);
    if (no!.setning < 0) continue;
    pairs++;
    const vis = synlig(f, mine);
    every(f.n, f.g, (row) => { if (sant(b.clues[no!.setning], row, f.n)) assert.ok(vis.some((v, y) => v !== TOM && (v === JA) !== (row[y % w] === Math.floor(y / w))), b.tekst[no!.setning]); });
  }
  assert.ok(pairs > 40, String(pairs));
});

test("a ja gives the rest of its row and column a pale nei, and takes it back", () => {
  const f = { n: 3, g: 2, rad: false }, mine = Array<number>(18).fill(TOM);
  mine[0] = NEI; mine[7] = JA; // row 1, column 1
  assert.deepEqual(synlig(f, mine), [NEI, 3, 0, 0, 0, 0, 3, JA, 3, 0, 0, 0, 0, 3, 0, 0, 0, 0]);
  assert.deepEqual(linje(f, 7).sort((a, b) => a - b), [1, 6, 8, 13]);
  mine[7] = TOM;
  assert.deepEqual(synlig(f, mine), mine);
});

// ── the words ───────────────────────────────────────────────────────
const FORMS: Record<string, string> = { rød: "rød|røde|rødt", blå: "blå|blått", grønn: "grønn|grønne|grønt", gul: "gul|gule|gult", svart: "svart|svarte", hvit: "hvit|hvite|hvitt" };
/** Where in the sentence a column or a row is named; −1 when it is not. */
function named(b: Brett, h: Historie, x: number, t: string): number {
  const find = (s: string) => t.search(new RegExp(`(?<!\\p{L})(${s})(?!\\p{L})`, "iu"));
  if (x < 0) return h.rad ? find(`${h.rad.sted} ${-x}`) : find(b.navn[-1 - x]);
  const k = kolonne(b.form, h, x);
  return "venn" in k ? find(k.venn) : find(FORMS[k.ting.id] ?? [k.ting.b, k.ting.u].join("|"));
}
/** What the words say, against what the clue means. */
function reads(b: Brett, h: Historie, u: Utsagn, t: string): void {
  const f = b.form, has = (re: RegExp) => re.test(t), place = u.k === "ende" || u.k === "ikkeEnde", at = u.e.slice(0, place ? 1 : undefined).map((x) => named(b, h, x, t));
  assert.ok(at.every((i) => i >= 0), `names all it is about: ${t}`);
  // Nobody and nothing else on the board is mentioned.
  const kin = u.k === "egen" ? new Set([groupOf(f, u.ut![0])]) : new Set<number>(), own = t;
  // «is som er grønn» has a colour in it that may be a balloon's too: the property is looked at below.
  if (u.k === "egen") { const k = kolonne(f, h, u.ut![0]); if ("ting" in k) t = t.replace(k.slag.egen[u.egen!].sies, ""); }
  for (let c = 0; c < f.n * f.g; c++) if (!u.e.includes(c) && !kin.has(groupOf(f, c))) assert.equal(named(b, h, c, t), -1, t);
  if (!f.rad) b.navn.forEach((_, r) => { if (!u.e.includes(-1 - r)) assert.equal(named(b, h, -1 - r, t), -1, t); });
  t = own;
  const kø = h.rad?.id === "kø", skilt = u.k === "skilt";
  assert.equal(has(/(?<!\p{L})ikke(?!\p{L})/u), u.k === "ikke" || u.k === "ikkeEnde" || (skilt && !kø), t);
  assert.equal(has(/verken .+ eller /i), u.k === "verken" || u.k === "verkenS" || (skilt && kø), t);
  assert.equal(has(/enten .+ eller /i), u.k === "enten" || u.k === "entenS", t);
  if (kø) {
    // In the queue: number 1 is first, so «foran» is what has the lower number.
    assert.equal(has(/verken rett foran eller rett bak /), skilt, t);
    assert.equal(has(/(?<!verken )rett foran eller rett bak /), u.k === "ved", t);
    assert.equal(has(/ rett foran seg og .+ rett bak seg, eller omvendt\.$/), u.k === "mellom", t);
    assert.equal(has(/rett (foran|bak) /) && !has(/ eller /), u.k === "venstre", t);
    assert.equal(has(/et sted (foran|bak) /), u.k === "foran", t);
    if (u.k === "venstre" || u.k === "foran") assert.equal(has(/ foran /), at[0] < at[1], t);
    assert.equal(has(/(først|sist) i køen\.$/) && !has(/først eller sist/), place, t);
    if (place) assert.equal(has(/først i køen/), u.e[1] === -1, t);
    assert.equal(has(/først eller sist i køen\.$/), u.k === "ytterst", t);
    assert.equal(has(/noen både foran og bak seg\.$/), u.k === "innerst", t);
    assert.doesNotMatch(t, /venstre|høyre|ytterste|på hver side|på begge sider/, t);
  } else {
  assert.doesNotMatch(t, /(?<!\p{L})(foran|bak|køen)(?!\p{L})/u, t);
  assert.equal(has(/rett til (venstre|høyre) for/), u.k === "venstre", t);
  assert.equal(has(/et sted til (venstre|høyre) for/), u.k === "foran", t);
  if (u.k === "venstre" || u.k === "foran") assert.equal(has(/til venstre for/), at[0] < at[1], t);
  assert.equal(has(/ved siden av /) && !has(/løper alltid/), u.k === "ved" || u.k === "skilt", t);
  assert.equal(has(/lengst til (venstre|høyre)\.$/), place, t);
  if (place) assert.equal(has(/lengst til venstre/), u.e[1] === -1, t);
  assert.equal(has(/ytterste|ytterst i rekka/), u.k === "ytterst", t);
  assert.equal(has(/på begge sider\.$|på hver side\.$/), u.k === "innerst", t);
  assert.equal(has(/ på den ene siden og .+ på den andre\.$/), u.k === "mellom", t);
  }
  if (u.k === "mellom") assert.ok(at[0] < at[1] && at[0] < at[2], t);
  if (u.k === "egen") {
    const k = kolonne(f, h, u.ut![0]);
    assert.ok("ting" in k);
    const p = k.slag.egen[u.egen!];
    assert.ok(t.endsWith(`${p.sies}.`) || t.includes(p.sies.slice(p.sies.indexOf("samme farge"))), t);
    assert.deepEqual(colsOf(f, groupOf(f, u.ut![0])).filter((c) => { const x = kolonne(f, h, c); return "ting" in x && !p.ja.includes(x.ting.id); }), u.ut);
  }
}
/** Right Norwegian, as far as a machine can tell: the list in the report's folder is for a person. */
function wellMade(t: string): void {
  assert.match(t, /^[A-ZÆØÅ][^.!?]*\.$/, t);
  assert.doesNotMatch(t, /undefined|null|hverken|  | ,|\bhan\b|\bhun\b/, t);
  assert.doesNotMatch(t, /(?<!\p{L})(rød|grønn|gul|hvit) (hus|telt|bord)(?!\p{L})|(?<!\p{L})(rødt|blått|grønt|gult|hvitt) (båt|sykkel|lue|ballong|paraply|sekk|genser|drage|koffert|lykt|vogn|rakett)(?!\p{L})/u, t);
  assert.doesNotMatch(t, /(?<!\p{L})(den|det) (rød|grønn|gul|svart|hvit)t? /iu, t);
  if (/^Den som /.test(t)) assert.match(t, /^Den som [^,]+, (har|spiller|spiser|går|samler|bor|sover|sitter|driver|trener|må|er|leser|skal|dyrker|reiser|står) /, t);
  // A clause inside the sentence ends with a comma before the verb: «Raketten som skal til Mars, står …».
  if (/^(?!Den )\p{L}+ (som|til den som) /u.test(t)) assert.match(t, /^\p{L}+ (som|til den som) [^,]+, (står|ligger|sitter|er|har) /u, t);
}

test("each sentence names what it is about, and says it the right way round", () => {
  for (const { level, step } of STEPS) for (const b of boards(level, step, level === 4 ? 40 : 150)) {
    const h = historie(b);
    b.clues.forEach((u, i) => { for (const t of si(b.form, h, u)) { wellMade(t); reads(b, h, u, t); } assert.ok(si(b.form, h, u).includes(b.tekst[i])); });
    assert.equal(new Set(b.tekst).size, b.tekst.length);
    assert.match(b.start, /^[A-Z]\p{L}+, .+ og .+\.$/u);
    for (const p of b.navn) assert.ok(b.start.includes(p));
  }
});

test("all the pairs of things say it well too, also those these boards did not draw", () => {
  let many = 0;
  for (const { level, step } of STEPS) for (const [rad, ...slag] of TRINN[level][step].tema) {
    // All the things there are, as one wide table; only the words are looked at.
    const n = 8, g = slag.length + (rad ? 1 : 0), f = { n, g, rad: !!rad }, h = historie({ rad, navn: [...NAVN], slag, ting: slag.map((s) => SLAG.get(s)!.ting.map((t) => t.id)) }), from = rad ? 1 : 0;
    const things = slag.flatMap((s, k) => SLAG.get(s)!.ting.map((_, i) => (k + from) * n + i)), who = rad ? [0, 1] : [-1, -2], group = (c: number) => Math.floor(c / n);
    for (const x of things) for (const s of [who[0], ...(rad ? [-2] : []), ...things.filter((y) => group(y) !== group(x))]) for (const k of ["er", "ikke"] as const) for (const t of si(f, h, { k, e: [s, x] })) { wellMade(t); many++; }
    for (const x of things) for (const k of ["verkenS", "entenS"] as const) for (const t of si(f, h, { k, e: [x, ...who] })) { wellMade(t); many++; }
    if (rad) for (const x of [0, ...things]) for (const y of [1, ...things]) if (x !== y) for (const k of ["venstre", "ved", "foran"] as const) for (const t of si(f, h, { k, e: [x, y] })) { wellMade(t); many++; }
  }
  assert.ok(many > 5000, String(many));
});

test("the things: forms, properties and names hold together, and each has its picture", () => {
  for (const s of SLAG.values()) {
    assert.ok(s.ting.length >= 6, s.id);
    assert.equal(new Set(s.ting.map((t) => t.id)).size, s.ting.length);
    for (const t of s.ting) assert.match(bilde(s.id, t.id), /^<svg .{100,}<\/svg>$/s, `${s.id} ${t.id}`);
    for (const p of s.egen) {
      assert.ok(p.ja.length && p.nei.length);
      for (const id of [...p.ja, ...p.nei]) assert.ok(s.ting.some((t) => t.id === id), `${s.id}: ${id}`);
      assert.equal(new Set([...p.ja, ...p.nei]).size, p.ja.length + p.nei.length, p.sies);
    }
  }
  for (const p of NAVN) { assert.doesNotMatch(p, /[sxz]$/); assert.match(portrett(p), /<svg/); }
  // Over a narrow column there is room for a short word only.
  for (const b of boards(4, 0, 20)) for (const w of b.ting.flat()) assert.ok(w.length <= SMAL, w);
  // Colours are not told apart by colour alone: the word stands under each, and in the picture's own caption.
  for (const b of boards(3, 0, 20)) { const s = scene(b.rad, b.slag, b.navn.map((venn) => ({ venn, har: {} }))); assert.equal(s.plasser.length, 4); for (const [i, p] of s.plasser.entries()) assert.ok(p.includes(`>${i + 1}</text>`)); }
});

// ── the rounds ──────────────────────────────────────────────────────
test("level 1 is a stair of three with a new kind of thing each time; the others are one board", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const qs = roundQuestions(eier, 1, seed), bs = qs.map((q) => (q as { data: unknown }).data as Brett);
    assert.deepEqual(bs.map((b) => [b.form.n, b.form.g]), [[3, 1], [4, 1], [3, 2]]);
    assert.equal(new Set(bs.flatMap((b) => b.slag)).size, 4);
  }
  assert.deepEqual([2, 3, 4].map((l) => ((roundQuestions(eier, l, 3)[0] as { data: unknown }).data as Brett).form), [{ n: 4, g: 2, rad: false }, { n: 4, g: 2, rad: true }, { n: 5, g: 3, rad: true }]);
});

test("the next story is about something else: none of the last ones comes again before the others have been", () => {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  try {
    for (const level of [2, 3, 4]) {
      const seen: string[] = [], key = `veggen.spill.eier.hatt.${level}`, most = Math.floor(TRINN[level][0].tema.length / 2);
      for (let k = 0; k < 60; k++) {
        const s = eier.seed!(level, k * 7919), [om] = emner(level, s);
        assert.ok(!seen.slice(0, most).includes(om), `${level}: ${om}`);
        seen.unshift(om);
        store.set(key, JSON.stringify(seen.slice(0, most)));
      }
      assert.ok(new Set(seen).size > TRINN[level][0].tema.length * 0.8, `level ${level}: ${new Set(seen).size}`);
    }
    // What is said beforehand is what the board is about, but for the rare draw that gives no clues.
    for (const level of LEVELS) { let same = 0; for (let k = 0; k < 12; k++) if (emner(level, 50 + k).join() === roundQuestions(eier, level, 50 + k).map((q) => emne((q as { data: unknown }).data as Brett)).join()) same++; assert.ok(same >= 11, `level ${level}: ${same}`); }
    store.set("veggen.spill.eier.hatt.2", "{");
    assert.equal(eier.seed!(2, 9), 9, "a broken note is no note");
  } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});

test("every place has its words, its scene and its evening", () => {
  const all = Object.values(TRINN).flat().flatMap((t) => t.tema);
  for (const rad of RAD.keys()) assert.ok(all.filter((t) => t[0] === rad).length >= 2, rad);
  for (const [id, ...slag] of all) for (const n of [4, 5]) {
    const rad = { id: id ?? slag.join() }, s = scene(id, slag, Array.from({ length: n }, (_, i) => ({ venn: NAVN[i], har: Object.fromEntries(slag.map((x) => [x, SLAG.get(x)!.ting[i].id])) })));
    assert.equal(s.w, n * 200);
    // Every thing that is known can be seen somewhere in its own place: also what is worn, which is part of the friend.
    s.plasser.forEach((p, i) => { for (const x of slag) assert.ok(["genser", "lue", "kostyme"].includes(x) || p.includes(`"${x}:${SLAG.get(x)!.ting[i].id}"`), `${rad.id} ${x}`); });
    assert.ok(s.bak.length > 400 && s.slutt.length > 400 && s.bak !== s.slutt, rad.id);
    assert.doesNotMatch(s.bak + s.slutt + s.plasser.join(""), /undefined|NaN/, rad.id);
  }
});

test("ten boards in a row are not alike: the stories and the kinds of sentence change", () => {
  for (const level of LEVELS) {
    const bs = Array.from({ length: 10 }, (_, s) => (roundQuestions(eier, level, 100 + s).at(-1) as { data: unknown }).data as Brett);
    assert.ok(new Set(bs.map((b) => `${b.rad} ${b.slag}`)).size >= 4, `level ${level}`);
    assert.ok(new Set(bs.flatMap((b) => b.clues.map((u) => u.k))).size >= (level === 1 ? 4 : level === 2 ? 6 : 9), `level ${level}`);
    assert.equal(new Set(bs.map((b) => b.tekst.join(" "))).size, 10);
    for (const b of bs) assert.ok(dybde(b.form, b.clues.map((u) => sier(b.form, u))) >= [3, 4, 5, 9][level - 1], `level ${level} asks her to think`);
    for (const b of bs) for (const k of new Set(b.clues.map((u) => u.k))) assert.ok(b.clues.filter((u) => u.k === k).length <= 3);
  }
});

test("the finished table is right; one she gave up is not, whatever she had marked", () => {
  for (const level of LEVELS) {
    const q = eier.make(level, rng(5));
    assert.ok(q.kind === "board" && q.answer === (q.data as Brett).row.join(""));
    assert.ok(check(q, q.answer));
    assert.ok(!check(q, `gitt opp ${fasit((q.data as Brett).form, (q.data as Brett).row).join("")}`));
    assert.deepEqual(JSON.parse(JSON.stringify(q)), q, "only text and numbers: it can be made again and compared");
  }
});

test("a board she left half done is the one she gets next; a broken note is not", () => {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
  try {
    assert.equal(eier.seed!(2, 9), 9);
    store.set("veggen.spill.eier.2", JSON.stringify({ seed: 5, about: "x", mine: "012", strøket: [] }));
    assert.equal(eier.seed!(2, 9), 5);
    assert.equal(eier.seed!(3, 9), 9);
    for (const bad of ["", "null", "{", '{"seed":5}', '{"seed":5,"about":"x","mine":"9","strøket":[]}', '{"seed":5,"about":"x","mine":"0"}']) { store.set("veggen.spill.eier.2", bad); assert.equal(eier.seed!(2, 9), 9, bad); }
  } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});
