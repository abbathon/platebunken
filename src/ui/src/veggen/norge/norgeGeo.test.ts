import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Dir } from "../klodeGeo.ts";
import { BREDDE, HØYDE, INNFELT, I_SØR, KNAPP, MERKER, MERKE_B, MERKE_H, fylkeFormer, iKm, merkePlass, nesteFylke, påJorda, påKartet, ramme, retning, treff, underPunkt, utsnittene, type XY } from "./norgeGeo.ts";
import { FYLKER, navn } from "./norgeData.ts";
import { STORE } from "./finnFylket.ts";

const shapes = fylkeFormer(JSON.parse(readFileSync(new URL("./fylker.topo.json", import.meta.url), "utf8")));
const U = utsnittene(shapes), at = (nr: string) => shapes.find((s) => s.key === nr)!.at;
const boks = (syn: "hele" | "sør", nr: string) => { const r = ramme(shapes.filter((s) => s.key === nr)), u = U[syn]; return { x0: BREDDE / 2 + (r.x0 - u.x) * u.k, x1: BREDDE / 2 + (r.x1 - u.x) * u.k, y0: HØYDE / 2 + (r.y0 - u.y) * u.k, y1: HØYDE / 2 + (r.y1 - u.y) * u.k }; };

test("there and back again, and north is up", () => {
  for (const s of shapes) for (const u of [U.hele, U.sør]) { const p = underPunkt(u, påKartet(u, s.at)); assert.ok(Math.hypot(p[0] - s.at[0], p[1] - s.at[1]) < 1e-6); }
  assert.ok(iKm(at("56"))[1] < iKm(at("50"))[1] && iKm(at("50"))[1] < iKm(at("42"))[1]);
  assert.ok(Math.abs(påJorda([0, 0])[1] - 65) < 1e-6);
});

test("every county is whole in the first view, the twelve in the second, and that one is at least twice as near", () => {
  for (const f of FYLKER) for (const syn of ["hele", "sør"] as const) {
    if (syn === "sør" && !I_SØR.has(f.nr)) continue;
    const b = boks(syn, f.nr); assert.ok(b.x0 >= 10 && b.x1 <= BREDDE - 10 && b.y0 >= 10 && b.y1 <= HØYDE - 80, `${syn} ${f.names[0]} ${JSON.stringify(b)}`);
  }
  assert.equal(I_SØR.size, 11); assert.ok(U.sør.k > U.hele.k * 2, `${U.hele.k} ${U.sør.k}`);
});

test("Svalbard's own map and the two signs lie at sea, clear of each other", () => {
  const [x, y, w, h] = INNFELT;
  for (const f of FYLKER) { const b = boks("hele", f.nr); assert.ok(b.x0 > x + w || b.y0 > y + h, f.names[0]); }
  for (const syn of ["hele", "sør"] as const) {
    const p = merkePlass(U[syn], at), box = MERKER.map((nr) => p[nr]);
    assert.ok(Math.abs(box[0]![0] - box[1]![0]) >= MERKE_B);
    for (const [cx, cy] of box) {
      assert.ok(cx - MERKE_B / 2 >= 0 && cx + MERKE_B / 2 <= KNAPP[0] && cy + MERKE_H / 2 <= HØYDE);
      for (const f of FYLKER) { const b = boks(syn, f.nr); assert.ok(b.y1 <= cy - MERKE_H / 2 || b.x1 < cx - MERKE_B / 2 || b.x0 > cx + MERKE_B / 2, `${syn}: a sign on ${f.names[0]}`); }
    }
  }
});

test("a finger can hit every county: on the map, or on its sign", () => {
  for (const f of FYLKER) {
    const syn: "hele" | "sør" = I_SØR.has(f.nr) ? "sør" : "hele", p = påKartet(U[syn], at(f.nr));
    assert.deepEqual(treff(shapes, syn, U[syn], p, "touch", { merker: true }), { hit: f.nr }, f.names[0]);
    // And with the finger a little off, it is that one, or unclear, and never another. Oslo is so small that its sign is for that.
    if (f.nr === "03") continue;
    for (const [dx, dy] of [[12, 0], [-12, 0], [0, 12], [0, -12]] as XY[]) {
      const t = treff(shapes, syn, U[syn], [p[0] + dx, p[1] + dy], "touch", { merker: true });
      assert.ok(t === "grense" || t === "nærmere" || (typeof t === "object" && t?.hit === f.nr), `${f.names[0]} ${JSON.stringify(t)}`);
    }
  }
  for (const syn of ["hele", "sør"] as const) for (const nr of MERKER) assert.deepEqual(treff(shapes, syn, U[syn], merkePlass(U[syn], at)[nr], "touch", { merker: true }), { hit: nr });
});

test("the seven of the first level can be hit on the whole map", () => {
  for (const nr of STORE) assert.deepEqual(treff(shapes, "hele", U.hele, påKartet(U.hele, at(nr)), "touch", { merker: true }), { hit: nr }, navn(nr));
});

test("an unclear tap is never a county", () => {
  assert.equal(treff(shapes, "hele", U.hele, påKartet(U.hele, at("03")), "touch", { merker: true }), "nærmere");
  assert.equal(treff(shapes, "hele", U.hele, [60, 60], "touch", { merker: true }), "svalbard");
  assert.equal(treff(shapes, "hele", U.hele, [60, 500], "touch", { merker: true }), null, "only sea");
  // Halfway between Nordland and Troms, where the nearer view has nothing.
  const edge = shapes.find((s) => s.key === "18")!, troms = shapes.find((s) => s.key === "55")!;
  const all = (g: typeof edge) => (g.geo.type === "Polygon" ? [g.geo.coordinates] : g.geo.coordinates).flat(2).map(String), both = all(edge).filter((p) => new Set(all(troms)).has(p));
  const p = both[Math.floor(both.length / 2)]!.split(",").map(Number) as XY;
  assert.equal(treff(shapes, "hele", U.hele, påKartet(U.hele, p), "touch", { merker: true }), "grense");
});

test("with no borders to see, a tap just outside is right", () => {
  const p = påKartet(U.hele, at("03"));
  assert.deepEqual(treff(shapes, "hele", U.hele, [p[0] + 14, p[1]], "touch", { merker: false, mål: "03" }), { hit: "03" });
  assert.notDeepEqual(treff(shapes, "hele", U.hele, påKartet(U.hele, at("50")), "touch", { merker: false, mål: "03" }), { hit: "03" });
});

test("the arrow keys reach every county from every other, and none jumps across the country", () => {
  for (const f of FYLKER) {
    const seen = new Set([f.nr]), go = [f.nr];
    for (let n = go.pop(); n; n = go.pop()) for (const d of ["left", "right", "up", "down"] as Dir[]) {
      const to = nesteFylke(shapes, n, d);
      if (!to) continue;
      const [a, b] = [iKm(at(n)), iKm(at(to))]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 480, `${navn(n)} ${d} ${navn(to)}`);
      if (!seen.has(to)) { seen.add(to); go.push(to); }
    }
    assert.equal(seen.size, 15, `${f.names[0]}: ${[...seen].map(navn)}`);
  }
  assert.equal(nesteFylke(shapes, "56", "right"), null); assert.equal(nesteFylke(shapes, "18", "down"), "50"); assert.equal(nesteFylke(shapes, "46", "right"), "33");
});

test("which way it is", () => {
  assert.equal(retning(at("33"), at("40")), "sør"); assert.equal(retning(at("50"), at("18")), "nordøst"); assert.equal(retning(at("32"), at("31")), "sør"); assert.equal(retning(at("31"), at("32")), "nord"); assert.equal(retning(at("34"), at("46")), "vest");
});
