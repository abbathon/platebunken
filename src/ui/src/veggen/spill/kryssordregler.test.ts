/** Kryssord: the moves. Both ways of writing a word work, what is settled stays, and help never lies. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { legg, type Kryss } from "./kryssordlegg.ts";
import { altFerdig, antallFerdige, fasit, ferdig, flytt, fraTekst, gale, gi, mestGitt, neste, ny, ordet, plan, skriv, snu, somTekst, velg, velgOrd, visFeil, visk, type Plan, type Spill } from "./kryssordregler.ts";
import { NIVÅ, ordene } from "./kryssord.ts";
import { rng } from "./engine.ts";

/**
 *   K A T T        1 across katt, 2 down tog, and 3 across gul from the last letter of tog
 *       O
 *       G U L
 */
const K: Kryss = { w: 5, h: 3, ord: [
  { ord: "katt", hint: "Mjau", x: 0, y: 0, ned: false, nr: 1, bok: [..."KATT"] },
  { ord: "gul", hint: "Som en sitron", x: 2, y: 2, ned: false, nr: 3, bok: [..."GUL"] },
  { ord: "tog", hint: "På skinner", x: 2, y: 0, ned: true, nr: 2, bok: [..."TOG"] },
] };
const P = plan(K), skrivAlt = (p: Plan, s: Spill, t: string) => [...t].reduce((a, c) => { const b = skriv(p, a.s, c); return { s: b.s, riktig: [...a.riktig, ...b.riktig] }; }, { s, riktig: [] as number[] });
const navn = (p: Plan, ns: number[]) => ns.map((n) => p.ord[n].o.ord);

test("the board: the answer, the holes, and the words of a square", () => {
  assert.equal(fasit(P.svar), "KATT...O....GUL");
  assert.deepEqual([P.i[0], P.i[2], P.i[7], P.i[4]], [[0, -1], [0, 2], [-1, 2], [-1, -1]]);
  const s = ny(P);
  assert.deepEqual([s.at, s.ned, ordet(P, s), somTekst(P, s)], [0, false, 0, "____..._....___"]);
});

test("a tap: across first, a second tap turns, a square of the same word keeps the way, and a hole is nothing", () => {
  let s = velg(P, ny(P), 12);
  assert.deepEqual([s.at, s.ned], [12, false]);
  assert.equal(velg(P, s, 4), s);
  s = velg(P, ny(P), 7);
  assert.deepEqual([s.at, s.ned], [7, true], "a square with a word down only");
  s = velg(P, s, 2);
  assert.deepEqual([s.at, s.ned], [2, true], "along the word she is on");
  s = velg(P, s, 2);
  assert.deepEqual([s.at, s.ned], [2, false], "again: turned");
  assert.equal(velg(P, velg(P, s, 0), 0).ned, false, "nothing to turn to");
  // The word across is done, the one down is not: that is the one she wants.
  const { s: katt } = skrivAlt(P, ny(P), "KATT");
  assert.equal(velg(P, velgOrd(P, katt, 1), 2).ned, true);
});

test("a word that is right settles, she stays on it, and the word that crosses it has its letter", () => {
  const { s, riktig } = skrivAlt(P, ny(P), "KATT");
  assert.deepEqual([navn(P, riktig), s.at, antallFerdige(P, s)], [["katt"], 3, 1]);
  assert.deepEqual(s.fast.flatMap((f, c) => (f ? [c] : [])), [0, 1, 2, 3]);
  assert.equal(somTekst(P, s), "KATT..._....___");
  const n = neste(P, s);
  assert.deepEqual([P.ord[ordet(P, n)].o.ord, n.at], ["gul", 12]);
});

test("the whole word, or only what is missing: both end right from where she is put", () => {
  const { s } = skrivAlt(P, ny(P), "KATT"), tog = velgOrd(P, s, 2);
  assert.equal(tog.at, 2, "the first square of the word, though it is settled");
  assert.deepEqual(navn(P, skrivAlt(P, tog, "TOG").riktig), ["tog"]);
  assert.deepEqual(navn(P, skrivAlt(P, tog, "OG").riktig), ["tog"]);
  // A word she has begun on: she goes on from there.
  const begynt = velgOrd(P, velgOrd(P, skrivAlt(P, tog, "TO").s, 0), 2);
  assert.equal(begynt.at, 12);
  assert.deepEqual(navn(P, skrivAlt(P, begynt, "G").riktig), ["tog"]);
});

test("the whole word always works, and only the missing letters nearly always, on the words of the app", () => {
  const { n, w, h, tries, mend } = NIVÅ[2], pool = ordene(2);
  let ord = 0, mangler = 0;
  for (let seed = 0; seed < 60; seed++) {
    const p = plan(legg(pool, seed, { n, w, h, tries, mend })!), r = rng(seed);
    for (let i = 0; i < p.ord.length; i++) {
      const { ruter, o } = p.ord[i], låst = new Set([ruter[r.int(0, ruter.length - 1)], ...(ruter.length > 4 ? [ruter[r.int(0, ruter.length - 1)]] : [])]);
      const s: Spill = { ...ny(p), har: p.svar.map((c, k) => (låst.has(k) ? c : "")), fast: p.svar.map((_, k) => låst.has(k)) }, der = velgOrd(p, s, i);
      ord++;
      assert.ok(ferdig(p, skrivAlt(p, der, o.bok.join("")).s, i), `${o.ord} written whole`);
      if (ferdig(p, skrivAlt(p, der, ruter.filter((c) => !låst.has(c)).map((c) => p.svar[c]).join("")).s, i)) mangler++;
    }
  }
  assert.ok(mangler / ord > 0.9, `${mangler} of ${ord}`);
});

test("full and wrong: how many, and where; a new letter takes the mark away", () => {
  let { s, riktig } = skrivAlt(P, ny(P), "KAPP");
  assert.deepEqual([riktig, gale(P, s, 0), s.at, ferdig(P, s, 0)], [[], 2, 3, false]);
  assert.equal(gale(P, s, 1), 0, "a word that is not full is not wrong");
  s = visFeil(P, s);
  assert.deepEqual([s.at, s.feil.flatMap((f, c) => (f ? [c] : []))], [2, [2, 3]]);
  ({ s, riktig } = skrivAlt(P, s, "T"));
  assert.deepEqual([s.feil[2], s.feil[3], s.at], [false, true, 3]);
  ({ s, riktig } = skrivAlt(P, s, "T"));
  assert.deepEqual(navn(P, riktig), ["katt"]);
  assert.equal(visFeil(P, s), s);
});

test("rubbing out: the letter she is at, else the one before; never one that is settled or given", () => {
  let { s } = skrivAlt(P, ny(P), "KA");
  assert.equal(s.at, 2);
  s = visk(P, s);
  assert.deepEqual([s.at, somTekst(P, s)], [1, "K___..._....___"]);
  s = visk(P, visk(P, visk(P, s)));
  assert.deepEqual([s.at, somTekst(P, s)], [0, "____..._....___"]);
  const { s: katt } = skrivAlt(P, ny(P), "KATT");
  let t = velgOrd(P, katt, 2);
  for (let i = 0; i < 6; i++) t = visk(P, t);
  assert.equal(somTekst(P, t), "KATT..._....___");
  const g = gi(P, ny(P)).s;
  assert.equal(somTekst(P, visk(P, visk(P, g))), "k___..._....___");
  assert.equal(somTekst(P, skriv(P, g, "X").s), "kX__..._....___", "written past it, not over it");
});

test("a letter given is always right, goes where it is needed, and enough of them finish the board, which then is not hers", () => {
  let s = ny(P), riktig: number[] = [];
  const mine = skrivAlt(P, s, "KO").s, ut = gi(P, { ...mine, at: 1 });
  assert.equal(somTekst(P, ut.s), "Ka__..._....___", "over a wrong letter, in the square she is at");
  assert.equal(somTekst(P, gi(P, { ...mine, at: 0 }).s), "Ka__..._....___", "the square she is at is right already");
  for (let i = 0; i < 7; i++) { assert.ok(!altFerdig(P, s)); const g = gi(P, s); s = g.s; riktig = [...riktig, ...g.riktig]; }
  assert.ok(!altFerdig(P, s));
  s = gi(P, s).s;
  assert.ok(altFerdig(P, s) && mestGitt(P, s));
  assert.equal(somTekst(P, s), fasit(P.svar).toLocaleLowerCase("nb"));
  assert.deepEqual(gi(P, s), { s, riktig: [] }, "nothing left to give");
  assert.ok(!mestGitt(P, gi(P, gi(P, ny(P)).s).s));
});

test("on boards of the app: letters given at random between hers never lie, and settled ones never go", () => {
  const { n, w, h, tries, mend } = NIVÅ[1], pool = ordene(1);
  for (let seed = 0; seed < 40; seed++) {
    const p = plan(legg(pool, seed, { n, w, h, tries, mend })!), r = rng(seed + 500);
    let s = ny(p);
    for (let k = 0; k < 120; k++) {
      const før = s, c = r.int(0, p.svar.length - 1);
      s = [() => gi(p, s).s, () => visk(p, s), () => skriv(p, s, r.pick([..."AEKLNORST"])).s, () => velg(p, s, c), () => snu(p, s), () => neste(p, s, -1), () => visFeil(p, s), () => flytt(p, s, 1, 0) ?? s][r.int(0, 7)]();
      s.fast.forEach((f, i) => assert.ok(!f || s.har[i] === p.svar[i]));
      s.gitt.forEach((g, i) => assert.ok(!g || s.har[i] === p.svar[i]));
      før.fast.forEach((f, i) => assert.ok(!f || s.fast[i]));
      assert.ok(p.svar[s.at] && p.ord[ordet(p, s)].ruter.includes(s.at) && p.ord[ordet(p, s)].o.ned === s.ned, "she is always in a word, and writes along it");
    }
    assert.deepEqual(somTekst(p, fraTekst(p, somTekst(p, s))!), somTekst(p, s));
  }
});

test("the arrows: over a hole, into the word that lies that way, and out at the edge", () => {
  const s = ny(P);
  assert.equal(flytt(P, s, -1, 0), null);
  assert.equal(flytt(P, s, 0, 1), null, "nothing below but holes");
  assert.deepEqual([flytt(P, { ...s, at: 2 }, 0, 1)!.at, flytt(P, { ...s, at: 2 }, 0, 1)!.ned], [7, true]);
  const g = flytt(P, { ...s, at: 7, ned: true }, 0, 1)!;
  assert.deepEqual([g.at, g.ned], [12, true]);
  assert.deepEqual([flytt(P, g, 1, 0)!.at, flytt(P, g, 1, 0)!.ned], [13, false]);
});

test("the next word: round and round past those that are done, also backwards", () => {
  const { s } = skrivAlt(P, ny(P), "KATT"), gul = neste(P, s), tog = neste(P, gul);
  assert.deepEqual([gul, tog, neste(P, tog)].map((x) => P.ord[ordet(P, x)].o.ord), ["gul", "tog", "gul"]);
  assert.equal(P.ord[ordet(P, neste(P, gul, -1))].o.ord, "tog");
  const alt = skrivAlt(P, velgOrd(P, skrivAlt(P, velgOrd(P, s, 1), "GUL").s, 2), "OG").s;
  assert.ok(altFerdig(P, alt));
  assert.equal(neste(P, alt), alt);
});

test("a board she left comes back as it was; a text of another board does not", () => {
  const { s } = skrivAlt(P, ny(P), "KATT"), t = gi(P, velgOrd(P, s, 1)).s, igjen = fraTekst(P, somTekst(P, t))!;
  assert.deepEqual([igjen.har, igjen.fast, igjen.gitt], [t.har, t.fast, t.gitt]);
  assert.equal(P.ord[ordet(P, igjen)].o.ord, "gul", "on the first word not done");
  for (const galt of ["", "KATT", "KATT...O....GULX", "KATTO..O....GUL", "K1TT...O....GUL"]) assert.equal(fraTekst(P, galt), null, galt);
  // A small letter that is wrong was not given by the page: it counts as hers.
  assert.equal(fraTekst(P, "x___..._....___")!.gitt[0], false);
});
