/** Kryssord: every crossword holds together, says nothing by accident, and is the same for the same seed. Checked from the outside, with nothing taken from the layer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bokstaver, krangler, legg, PLASSER, rutenett, rutene, stokken, UKE_MEST, ukeord, type Kryss, type Ord } from "./kryssordlegg.ts";
import { NIVÅ, ordene } from "./kryssord.ts";
import { GAATER } from "../../../../ukeplan/gaater.ts";
import { rng, shuffle } from "./engine.ts";

/** All that is written on the board, two letters or more, whichever way; and whether every letter can be reached from the first. */
function sjekk(k: Kryss): { hel: boolean; står: string[] } {
  const g = Array.from({ length: k.h }, () => new Array<string>(k.w).fill("")), at = (x: number, y: number) => g[y]?.[x] ?? "", står: string[] = [];
  for (const o of k.ord) o.bok.forEach((c, i) => {
    const y = o.y + (o.ned ? i : 0), x = o.x + (o.ned ? 0 : i);
    assert.ok(x >= 0 && y >= 0 && x < k.w && y < k.h, "outside the board");
    assert.ok(!g[y][x] || g[y][x] === c, "two letters in one square");
    g[y][x] = c;
  });
  const alle: string[] = [];
  for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
    if (at(x, y)) alle.push(`${x},${y}`);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!at(x, y) || at(x - dx, y - dy) || !at(x + dx, y + dy)) continue;
      let s = "";
      for (let i = 0; at(x + dx * i, y + dy * i); i++) s += at(x + dx * i, y + dy * i);
      står.push(`${x},${y},${dy ? "ned" : "bort"},${s}`);
    }
  }
  const sett = new Set([alle[0]]), gå = [alle[0]];
  while (gå.length) { const [x, y] = gå.pop()!.split(",").map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = `${x + a},${y + b}`; if (at(x + a, y + b) && !sett.has(p)) { sett.add(p); gå.push(p); } } }
  return { hel: sett.size === alle.length, står: står.sort() };
}
/** One piece, only the words asked for, inside the board, no word in another's clue, and numbered as they are read. */
function god(k: Kryss, w: number, h: number, hennes: ReadonlySet<string> = new Set()): void {
  const navn = k.ord.map((o) => o.ord).join(" "), { hel, står } = sjekk(k);
  assert.ok(hel, navn);
  assert.deepEqual(står, k.ord.map((o) => `${o.x},${o.y},${o.ned ? "ned" : "bort"},${o.bok.join("")}`).sort(), navn);
  assert.ok(k.w <= w && k.h <= h, `${k.w} x ${k.h}: ${navn}`);
  for (const [i, a] of k.ord.entries()) for (const b of k.ord.slice(i + 1)) assert.ok((hennes.has(a.ord) && hennes.has(b.ord)) || !krangler(a, b), `${a.ord} and ${b.ord}`);
  const starts = [...new Set(k.ord.map((o) => o.y * 100 + o.x))].sort((a, b) => a - b);
  for (const o of k.ord) assert.equal(o.nr, starts.indexOf(o.y * 100 + o.x) + 1);
}

test("the letters that go in the squares", () => {
  for (const [ord, ut] of [["kjøkken", "KJØKKEN"], ["ål", "ÅL"], ["ba\u030Al", "BÅL"], ["T-skjorte", "TSKJORTE"], ["ha det", "HADET"], ["kafé", "KAFE"], ["Ærlig", "ÆRLIG"], ["17", ""]]) assert.equal(bokstaver(ord).join(""), ut);
});

test("two words keep apart when one gives the other away", () => {
  const o = (ord: string, hint = "") => ({ ord, hint });
  assert.ok(krangler(o("snø"), o("snømann")) && krangler(o("natt"), o("måne", "Den lyser på himmelen om natta")) && krangler(o("is", "Kald"), o("is")));
  assert.ok(!krangler(o("is"), o("pris")) && !krangler(o("katt", "Et dyr som sier mjau"), o("hund", "Et dyr som bjeffer")) && !krangler(o("ost"), o("mus", "Den er liten og kostbar")));
  assert.ok(krangler(o("ha det"), o("farvel", "Et annet ord for ha det")));
});

test("a deck: every crossword is whole and full, no word comes twice, and the seed makes it again", () => {
  for (const [nivå, v] of Object.entries(NIVÅ)) {
    const pool = ordene(Number(nivå));
    for (let deck = 0; deck < 12; deck++) {
      const hadde = new Set<string>(), g = stokken(pool, deck, v), first: string[] = [];
      for (let i = 0; i < v.brett; i++) {
        const k = g.next().value;
        god(k, v.w, v.h);
        assert.equal(k.ord.length, v.n, `level ${nivå}, deck ${deck}, place ${i}`);
        for (const o of k.ord) { assert.ok(!hadde.has(o.ord), `${o.ord} twice: level ${nivå}, deck ${deck}`); hadde.add(o.ord); }
        if (i < 2) first.push(JSON.stringify(k));
      }
      if (deck < 3) { const igjen = stokken(pool, deck, v); assert.deepEqual([igjen.next().value, igjen.next().value].map((k) => JSON.stringify(k)), first); }
    }
    assert.ok(v.brett <= PLASSER);
  }
});

test("when the deck is used up there is a new one, and it goes on", () => {
  const v = NIVÅ[1], g = stokken(ordene(1).slice(0, 14), 3, v);
  for (let i = 0; i < 6; i++) { const k = g.next().value; god(k, v.w, v.h); assert.ok(k.ord.length >= 4); }
});

const uke = (...ws: string[]): Ord[] => ws.map((ord) => ({ ord, hint: "" }));
const VÅRE = [2, 3, 4].flatMap((t) => GAATER[t].map(([ord, hint]) => ({ ord, hint })));
const UKER: Record<string, Ord[]> = {
  vinter: uke("hytte", "kjøkken", "skøyter", "vinter", "snø", "ski", "vott", "bål"),
  dobbel: uke("katt", "hatt", "natt", "takk", "bakke", "sekk", "kopp", "penn", "ball", "vegg", "nett", "gutt"),
  sj: uke("skje", "sjø", "skjorte", "sjokolade", "skjerf", "stjerne", "kanskje", "sjiraff", "skjell", "sjelden"),
  hv: uke("hva", "hvem", "hvor", "hvorfor", "jeg", "det", "god", "land", "selv", "gjerne"),
  korte: uke("by", "fly", "sky", "ny", "ku", "nå", "små", "grå"),
  fraser: uke("ha det", "god natt", "t-skjorte", "is", "god morgen", "takk", "hei"),
  tre: uke("ål", "øre", "hytte"),
};
test("the week's words: all of them, on one board or two, joined by ours where they do not meet", () => {
  for (const [navn, ord] of Object.entries(UKER)) for (let seed = 1; seed <= 12; seed++) {
    const ut = ukeord(ord, seed, VÅRE), hennes = new Set(ord.map((o) => o.ord)), med = ut.flatMap((k) => k.ord.map((o) => o.ord)), alle = `${navn}, seed ${seed}: ${med.join(" ")}`;
    assert.ok(ut.length === 1 || ut.length === 2, alle);
    for (const k of ut) { god(k, 10, 9, hennes); assert.ok(k.ord.length >= 5 && k.ord.length <= UKE_MEST + 2, alle); assert.ok(k.ord.some((o) => hennes.has(o.ord)), alle); }
    assert.equal(new Set(med.filter((o) => hennes.has(o))).size, med.filter((o) => hennes.has(o)).length, `a word of hers twice: ${alle}`);
    assert.ok([...hennes].filter((o) => !med.includes(o)).length <= 1, `left out ${[...hennes].filter((o) => !med.includes(o))}: ${alle}`);
    assert.deepEqual(ukeord(ord, seed, VÅRE), ut);
  }
});
test("the week's words: one, too long, none at all, and more than two boards can hold", () => {
  assert.deepEqual(ukeord([], 1, VÅRE), []);
  assert.deepEqual(ukeord(uke("sommerfuglhage"), 1, VÅRE), []);
  const [en] = ukeord(uke("hytte"), 1, VÅRE);
  assert.ok(en.ord.length === 5 && en.ord.some((o) => o.ord === "hytte"));
  const mange = shuffle(VÅRE, rng(9)).slice(0, 24).map((o) => ({ ...o })), ut = ukeord(mange, 4, []);
  assert.equal(ut.length, 2);
  for (const k of ut) assert.ok(k.ord.length >= 7 && k.ord.length <= UKE_MEST, String(k.ord.length));
});

test("the board as letters, and the squares of a word", () => {
  const k = legg(UKER.vinter, 2, { n: 8, w: 10, h: 9, tries: 10, mend: 10, alle: true })!, g = rutenett(k);
  assert.equal(g.length, k.w * k.h);
  for (const o of k.ord) assert.equal(rutene(k, o).map((c) => g[c]).join(""), o.bok.join(""));
});
