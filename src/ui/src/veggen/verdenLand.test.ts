import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoContains, geoDistance } from "d3-geo";
import { feature, neighbors } from "topojson-client";
import { AREAS, LAND, NEIGHBOURS, areaAt, landById, landKey, type Land } from "./verdenLand.ts";
import { PLACES } from "./verdenData.ts";

type Shape = { id?: string; properties: { name: string } };
const map = createRequire(import.meta.url);
const maps = (["110m", "50m"] as const).map((r) => {
  const topo = map(`world-atlas/countries-${r}.json`);
  const shapes = topo.objects.countries.geometries as Shape[];
  return { r, topo, shapes, keys: shapes.map(landKey), geo: (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection).features };
});
const byCc = new Map(LAND.filter((l) => l.cc).map((l) => [l.cc!, l]));
const ALL: Land[] = [...LAND, ...AREAS.map((a) => a.land).filter((l) => !LAND.includes(l))];

test("every shape in both maps has an answer, one each, and no answer is without a shape", () => {
  for (const { r, shapes, keys } of maps) {
    assert.equal(new Set(keys).size, shapes.length, `${r}: every shape has a key of its own`);
    for (const k of keys) assert.ok(landById(k), `${r}: ${k}`);
  }
  assert.deepEqual(LAND.map((l) => l.id).sort(), [...maps[1]!.keys].sort(), "nothing is left out, and nothing is there for no shape");
  assert.equal(new Set(ALL.map((l) => l.id)).size, ALL.length);
  const cc = ALL.flatMap((l) => l.cc ?? []);
  assert.equal(new Set(cc).size, cc.length);
  assert.equal(new Set(ALL.map((l) => l.name)).size, ALL.length, "no two places with one name");
});

test("the rows are whole: names, points, zones, figures", () => {
  for (const l of ALL) {
    const at = `${l.id} ${l.name}`;
    assert.match(l.id, /^(\d{3}|[A-Z].+)$/, at);
    assert.ok(l.cc === null || /^[a-z]{2}$/.test(l.cc), at);
    assert.ok(l.name && l.name === l.name.trim() && l.continent, at);
    assert.equal(l.capital === null, l.capitalAt === null, at);
    if (l.capitalAt) {
      const [lon, lat] = l.capitalAt;
      assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 78, at);
      assert.deepEqual([+lon.toFixed(2), +lat.toFixed(2)], [lon, lat], `${at}: two decimals`);
    }
    if (l.zone) assert.doesNotThrow(() => new Intl.DateTimeFormat("nb", { timeZone: l.zone! }), at);
    if (l.people) assert.ok(Number.isInteger(l.people.n) && l.people.n > 0 && l.people.year >= 2015 && l.people.year <= 2026, at);
    if (l.area !== null) assert.ok(l.area > 0 && l.area < 17_200_000, at);
    assert.ok(l.languages.every((x) => x && x === x.trim() && x === x.toLowerCase()) && l.languages.length <= 4, at);
    assert.ok(l.currency === null || l.currency === l.currency.trim(), at);
  }
});

test("no place without a flag is without a line, and a country has everything", () => {
  for (const l of ALL) {
    if (!l.cc) assert.ok(l.area_note, `${l.name}: no flag, so a line in its place`);
    if (l.area_note) assert.ok(l.area_note.length <= 90 && /[.»]$/.test(l.area_note), `${l.name}: ${l.area_note}`);
    else assert.ok(l.cc && l.capital && l.zone && l.languages.length && l.people && l.area && l.currency, `${l.name} is a country`);
  }
});

test("the countries are those Norway's lists have", () => {
  // Språkrådet's «Navn på stater» has 197: Tuvalu is on neither map, and Cookøyene comes from Utenriksdepartementet's list.
  const countries = LAND.filter((l) => !l.area_note);
  assert.equal(countries.length, 197);
  for (const cc of ["ps", "xk", "va", "ck", "nu"]) assert.ok(countries.includes(byCc.get(cc)!), cc);
  for (const id of ["158", "732", "Somaliland", "N. Cyprus", "010", "238"]) assert.ok(!landById(id)!.cc && landById(id)!.area_note, id);
});

test("a capital lies in its own country on the map", () => {
  const geo = new Map(maps[1]!.geo.map((f, i) => [maps[1]!.keys[i]!, f]));
  for (const l of ALL) {
    // Of the Pitcairnøyene the map draws only another, larger island.
    if (!l.capitalAt || l.cc === "pn") continue;
    const f = geo.get(AREAS.find((a) => a.land === l)?.inside ?? l.id)!;
    // To the nearest corner of the coast: the map cuts corners.
    let near = geoContains(f, l.capitalAt) ? 0 : Infinity;
    const walk = (c: unknown): void => { if (typeof (c as number[])[0] === "number") near = Math.min(near, geoDistance(c as [number, number], l.capitalAt!) * 6371); else for (const x of c as unknown[]) walk(x); };
    if (near) walk((f.geometry as GeoJSON.Polygon).coordinates);
    assert.ok(near < 80, `${l.name}: ${l.capital} is ${near.toFixed(0)} km away`);
  }
});

test("the forty have a whole entry each, with the name the room already uses and a fact", () => {
  for (const [cc, p] of Object.entries(PLACES)) {
    const l = byCc.get(cc)!;
    assert.equal(l.id, p.id, cc);
    assert.equal(l.name, p.nb, cc);
    assert.ok(l.fact, `${cc} has a fact`);
    assert.equal(l.area_note, undefined, cc);
  }
});

test("a fact is short, and says above it where it was read and when", () => {
  const src = readFileSync(new URL("./verdenLand.ts", import.meta.url), "utf8");
  const lines = src.slice(src.indexOf("const FACTS"), src.indexOf("const noteOf")).split("\n").slice(1).filter((l) => l.startsWith("  "));
  for (let i = 0; i < lines.length; i += 2) {
    assert.match(lines[i]!, /^  \/\/ https:\/\/\S+.* · 20\d\d-\d\d-\d\d$/, lines[i + 1]);
    assert.match(lines[i + 1]!, /^  (?:[a-z]{2}|"\d{3}"): ".+",$/);
    // «Størst» and the like are read in two places.
    if (/størst|lengst|høyest|minst|eneste/i.test(lines[i + 1]!)) assert.match(lines[i]!, / \+ |, and /, lines[i + 1]);
  }
  const facts = ALL.filter((l) => l.fact);
  assert.equal(facts.length, lines.length / 2, "every fact reaches a place");
  for (const l of facts) assert.ok(l.fact!.length <= 90 && /[.»]$/.test(l.fact!) && !/!/.test(l.fact!), `${l.name}: ${l.fact!.length}`);
});

test("the facts our own rows can prove are right", () => {
  const countries = LAND.filter((l) => l.cc && l.area).sort((a, b) => b.area! - a.area!);
  assert.deepEqual(countries.slice(0, 2).map((l) => l.cc), ["ru", "ca"]);
  const { topo, keys } = maps[1]!, next = neighbors(topo.objects.countries.geometries);
  assert.deepEqual(next[keys.indexOf("426")]!.map((i) => keys[i]), ["710"], "Lesotho has one neighbour");
});

test("what the map draws inside another country is found first, in both maps", () => {
  const inOut: Record<string, [[number, number], [number, number]]> = {
    Krym: [[34.1, 44.95], [38.97, 45.04]], Golan: [[35.78, 33], [34.8, 32.08]], "275": [[34.4, 31.45], [34.8, 32.08]], "732": [[-13.1, 27.1], [-9.6, 30.42]],
    "254": [[-52.8, 4.2], [2.35, 48.86]], "312": [[-61.7, 16.15], [-61, 14.65]], "474": [[-61, 14.65], [-61.7, 16.15]], "638": [[55.5, -21.1], [45.15, -12.8]], "175": [[45.15, -12.8], [55.5, -21.1]],
    "744": [[16, 78.5], [18.96, 69.65]], "Jan Mayen": [[-8.5, 71], [10.74, 59.91]], Bonaire: [[-68.28, 12.17], [4.9, 52.37]], Saba: [[-62.98, 17.49], [-68.28, 12.17]],
  };
  assert.deepEqual(AREAS.map((a) => a.land.id).sort(), Object.keys(inOut).sort());
  for (const a of AREAS) {
    const [yes, no] = inOut[a.land.id]!;
    assert.equal(areaAt(a.inside, yes), a, a.land.name);
    assert.notEqual(areaAt(a.inside, no), a, a.land.name);
    assert.equal(areaAt("999", yes), undefined, "only inside its own shape");
    assert.deepEqual(a.ring[0], a.ring.at(-1), "closed");
    assert.ok(a.ring.length >= 5 && landById(a.of) && landById(a.inside), a.land.name);
  }
  for (const [cc, a] of [["ru", "Krym"], ["il", "Golan"], ["il", "275"], ["ma", "732"]] as const) {
    const area = AREAS.find((x) => x.land.id === a)!;
    assert.notEqual(area.of, byCc.get(cc)!.id, `${a} is not ${cc}, whatever the map draws`);
  }
});

test("the rings leave nothing of the area behind on the big shape", () => {
  // Every corner the map has there, in a box round the area, is inside the ring.
  const boxes: Record<string, [number, number, number, number]> = { Krym: [32.2, 44, 36.59, 46], "732": [-17.3, 21.4, -8.7, 27.6], "254": [-55, 1.8, -51, 6.3] };
  for (const { r, geo, keys } of maps) for (const [id, [w, s, e, n]] of Object.entries(boxes)) {
    const a = AREAS.find((x) => x.land.id === id)!, f = geo[keys.indexOf(a.inside)]!;
    const corners = (f.geometry as GeoJSON.MultiPolygon).coordinates.flat(f.geometry.type === "Polygon" ? 1 : 2) as unknown as [number, number][];
    const here = corners.filter(([x, y]) => x > w && x < e && y > s && y < n);
    assert.ok(here.length > 10, `${r} ${id}`);
    for (const p of here) assert.equal(areaAt(a.inside, p), a, `${r} ${a.land.name}: ${p}`);
  }
});

test("neighbours go both ways, and are the map's own but for the traps", () => {
  assert.deepEqual(Object.keys(NEIGHBOURS).sort(), LAND.filter((l) => l.cc && !l.area_note).map((l) => l.cc!).sort()); assert.ok(Object.keys(PLACES).every((cc) => NEIGHBOURS[cc]));
  for (const [cc, ns] of Object.entries(NEIGHBOURS)) {
    assert.equal(new Set(ns).size, ns.length, cc);
    for (const n of ns) {
      assert.ok(byCc.has(n) && n !== cc, `${cc}–${n}`);
      assert.ok(NEIGHBOURS[n]!.includes(cc), `${n} has ${cc} too`);
    }
  }
  // What the 50m map says and a child is not asked: Fransk Guyana, and places that are not countries
  // of their own here (Vest-Sahara, Hongkong, Macao, Siachenbreen).
  const trap = new Set(["fr–br", "br–fr", "fr–sr", "sr–fr"]);
  // And what it is too coarse to say: 150 metres at Kazungula, where there is a bridge.
  const tooShort: Record<string, string> = { bw: "zm", zm: "bw" };
  const { topo, keys } = maps[1]!, next = neighbors(topo.objects.countries.geometries);
  for (const [cc, ns] of Object.entries(NEIGHBOURS)) {
    const drawn = next[keys.indexOf(byCc.get(cc)!.id)]!.map((i) => landById(keys[i]!)!).filter((l) => !l.area_note).map((l) => l.cc!);
    assert.deepEqual([...drawn.filter((n) => !trap.has(`${cc}–${n}`)), ...(tooShort[cc] ? [tooShort[cc]] : [])].sort(), [...ns].sort(), cc);
  }
});
