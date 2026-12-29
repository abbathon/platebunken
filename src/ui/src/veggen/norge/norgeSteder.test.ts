import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kmBetween, landAt, nearTo, nextThatWay, EARTH_KM, type Dir, type LonLat } from "../klodeGeo.ts";
import { BREDDE, HØYDE, NÆRT, fylkeFormer, fylketVed, iKm, kystpunkter, rundtPunkt, type XY } from "./norgeGeo.ts";
import { FYLKER, navn } from "./norgeData.ts";
import { STEDER } from "./stederData.ts";
import { MÅL_PX, andreNavn, hvaOgHvor, kjentFra, langtFra, medSom, møtes, plassUnder, plassér, synlig, solOrd, soltid, tegnet, TEGNFORKLARING, type Boks, type Vårt } from "./norgeSteder.ts";

const shapes = fylkeFormer(JSON.parse(readFileSync(new URL("./fylker.topo.json", import.meta.url), "utf8")));
/** A little wider than the page's own letters. */
const w = (n: string, gull: boolean) => n.length * (gull ? 12 : 9.2) + (gull ? 34 : 10);
/** Invented, and one of them beside a name the map has. */
const VÅRE: Vårt[] = [{ n: "Solvik", p: [10.55, 59.75] }, { n: "Storhaugen", p: [10.9, 59.95], eget: "Her ligger hytta." }, { n: "Molde", p: [7.17, 62.74] }].map((v) => medSom(v as Vårt, STEDER));
const TRINN = [[2, "del"], [3, "nær"]] as const;

test("every place lies in the county it says, and a fjord at sea beside it", () => {
  for (const s of STEDER) {
    const inne = landAt(shapes, s.p);
    for (const f of s.f) assert.ok(navn(f), s.n);
    if (inne) { assert.ok(s.f.includes(inne), `${s.n} is in ${navn(inne)}`); assert.ok(s.k !== "fjord", `${s.n} is a fjord on land`); continue; }
    const kyst = nearTo(shapes, s.p, iKm(s.p), 60, iKm, 1 / EARTH_KM).filter((n) => s.f.includes(n.key))[0];
    assert.ok(kyst && kyst.px < (s.k === "fjord" ? 30 : s.g ? 6 : 2), `${s.n}: ${kyst?.px} km from its county`);
  }
  assert.equal(new Set(STEDER.map((s) => s.n + s.f[0])).size, STEDER.length);
  for (const f of FYLKER) assert.ok(STEDER.some((s) => s.f.includes(f.nr)), f.names[0]);
  for (const t of TEGNFORKLARING) assert.ok(STEDER.some((s) => tegnet(s.k) === t), t);
});

test("no name lies on another, and no two marks are nearer than a finger", () => {
  for (const våre of [[], VÅRE]) for (const [trinn, syn] of TRINN) for (const lys of [null, ...TEGNFORKLARING]) {
    const ps = plassér(STEDER, våre, { k: NÆRT[syn], trinn, w, lys });
    ps.forEach((a, i) => ps.slice(i + 1).forEach((b) => {
      assert.ok(!møtes(a.boks, b.boks), `${syn}: ${a.n} on ${b.n}`);
      if (!a.vårt || !b.vårt) assert.ok(Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) >= MÅL_PX, `${syn}: ${a.n} too near ${b.n}`);
    }));
    for (const p of ps) assert.equal(plassUnder(ps, p.vårt ? [p.boks[0] + p.boks[2] / 2, p.boks[1] + p.boks[3] / 2] : p.xy)?.key, p.key, `${syn}: a finger on ${p.n}`);
  }
});

test("every place has its name at the nearest step, and there are never too many at once", () => {
  const nær = plassér(STEDER, [], { k: NÆRT.nær, trinn: 3, w });
  assert.deepEqual(STEDER.filter((s) => !nær.some((p) => p.sted === s)).map((s) => s.n), []);
  for (const [trinn, syn] of TRINN) {
    const ps = plassér(STEDER, [], { k: NÆRT[syn], trinn, w });
    const flest = Math.max(...ps.map((m) => ps.filter((p) => synlig(p, [m.xy[0] - BREDDE / 2, m.xy[1] - HØYDE / 2])).length));
    assert.ok(flest <= 16, `${syn}: ${flest} names`);
  }
});

test("the family's own are there at every step, and never twice", () => {
  assert.ok(VÅRE[2]!.som && !VÅRE[0]!.som);
  for (const trinn of [1, 2, 3] as const) {
    const ps = plassér(STEDER, VÅRE, { k: trinn === 1 ? 0.49 : trinn === 2 ? NÆRT.del : NÆRT.nær, trinn, w });
    assert.equal(ps.filter((p) => p.vårt).length, 3); assert.equal(ps.filter((p) => p.n === "Molde").length, 1);
    if (trinn === 1) assert.equal(ps.length, 3);
    for (const p of ps.filter((x) => x.vårt)) assert.ok(p.boks[2] >= MÅL_PX && p.boks[3] >= MÅL_PX);
  }
  const sperret: Boks = [-400, 200, 300, 300];
  for (const p of plassér(STEDER, VÅRE, { k: 0.49, trinn: 1, w, opptatt: [sperret] })) assert.ok(!møtes(p.boks, sperret), p.n);
});

test("on the whole map a finger still reaches the counties, wherever the family's places are", () => {
  const k = 0.49, midt = shapes.filter((s) => !["03", "39"].includes(s.key)).map((s): XY => { const [x, y] = iKm(s.at); return [x * k, y * k]; });
  const ps = plassér(STEDER, VÅRE, { k, trinn: 1, w, helst: midt });
  for (const p of ps) for (const m of midt) assert.ok(!møtes(p.boks, [m[0] - 20, m[1] - 20, 40, 40]), p.n);
});

test("the arrow keys reach every name at a step", () => {
  for (const [trinn, syn] of TRINN) {
    const ps = plassér(STEDER, VÅRE, { k: NÆRT[syn], trinn, w }), sett = new Set([ps[0]!.key]), gå = [ps[0]!];
    for (let p = gå.pop(); p; p = gå.pop()) for (const d of ["left", "right", "up", "down"] as Dir[]) { const n = nextThatWay(p.at, d, ps, p.key); if (n && !sett.has(n.key)) { sett.add(n.key); gå.push(n); } }
    assert.deepEqual(ps.filter((p) => !sett.has(p.key)).map((p) => p.n), [], syn);
  }
});

test("the map cannot be moved away from Norway", () => {
  const kyst = kystpunkter(shapes);
  const u = rundtPunkt("nær", iKm([2, 66]), kyst, false);
  assert.ok(Math.min(...kyst.map((p) => Math.hypot(p[0] - u.x, p[1] - u.y))) <= 35.1);
  const oslo = iKm([10.746, 59.913]) as XY; assert.deepEqual(rundtPunkt("nær", oslo, kyst, true), { k: NÆRT.nær, x: oslo[0], y: oslo[1] });
  assert.equal(fylketVed(shapes, [5.3, 61.08]), "46"); assert.equal(fylketVed(shapes, [2, 66]), null);
});

test("what the card says", () => {
  const s = (n: string) => STEDER.find((x) => x.n === n)!;
  assert.equal(hvaOgHvor(s("Hinnøya")), "Øy i Nordland og Troms"); assert.equal(hvaOgHvor(s("Hornindalsvatnet")), "Innsjø i Vestland og i Møre og Romsdal"); assert.equal(hvaOgHvor(s("Røst")), "Øyer i Nordland");
  assert.equal(andreNavn(s("Kirkenes")), "På nordsamisk heter det Girkonjárga og på kvensk Kirkkoniemi."); assert.equal(andreNavn(s("Bergen")), null);
  assert.equal(s("Galdhøpiggen").h, 2469);
  const bergen = s("Bergen");
  assert.equal(langtFra({ n: "Oslo", p: [10.746, 59.913] }, bergen.p), "Omtrent 300\u00a0km vest for Oslo");
  assert.equal(langtFra(VÅRE[0]!, VÅRE[1]!.p), "Omtrent 30\u00a0km nordøst for Solvik");
  assert.equal(kjentFra([10.75, 59.91], []), null); assert.equal(kjentFra(bergen.p, [])!.n, "Oslo"); assert.equal(kjentFra(VÅRE[0]!.p, VÅRE)!.n, "Storhaugen");
});

test("the light on a day", () => {
  const nord: LonLat = [25.78, 71.17], oslo: LonLat = [10.75, 59.91], vinter = new Date(2026, 11, 21, 12), sommer = new Date(2026, 5, 21, 12);
  assert.equal(solOrd(nord, vinter), "I dag kommer ikke sola opp her."); assert.equal(solOrd(nord, sommer), "I dag går ikke sola ned her.");
  // The almanac: 5 h 53 min and 18 h 50 min in Oslo.
  assert.ok(Math.abs(soltid(oslo, vinter) - 353) <= 5, String(soltid(oslo, vinter))); assert.ok(Math.abs(soltid(oslo, sommer) - 1130) <= 6, String(soltid(oslo, sommer)));
  assert.ok(kmBetween(nord, oslo) > 1300);
});
