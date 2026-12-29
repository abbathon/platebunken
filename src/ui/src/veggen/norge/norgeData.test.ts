import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geoContains } from "d3-geo";
import { feature, mesh, neighbors } from "topojson-client";
import { EARTH_KM, shapeOf } from "../klodeGeo.ts";
import { FYLKER, SVALBARD, fylke, navn } from "./norgeData.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const topo: any = JSON.parse(readFileSync(new URL("./fylker.topo.json", import.meta.url), "utf8"));
const layer = topo.objects.N2000_fylker, gs = layer.geometries as { properties: { nr: string } }[];
const shapes = gs.map((g) => shapeOf(g.properties.nr, (feature(topo, g as never) as unknown as GeoJSON.Feature<GeoJSON.Polygon>).geometry));

test("the fifteen counties have the law's names, all of them, in its order", () => {
  // Inndelingslova § 29, as it stood on 2026-12-29 (last changed 1 July 2025).
  const LAW = `Østfold
Oslo
Akershus
Innlandet eller Sisdajve
Buskerud
Vestfold
Telemark
Agder
Rogaland
Vestland
Møre og Romsdal
Trøndelag eller Trööndelage
Nordland eller Nordlánnda eller Nordlánda eller Nordlaante
Troms eller Romsa eller Tromssa
Finnmark eller Finnmárku eller Finmarkku`;
  assert.deepEqual(FYLKER.map((f) => f.names.join(" eller ")), LAW.split("\n"));
});

test("each county has the number Kartverket gives it, and a shape", () => {
  const NR = { Østfold: "31", Oslo: "03", Akershus: "32", Innlandet: "34", Buskerud: "33", Vestfold: "39", Telemark: "40", Agder: "42", Rogaland: "11", Vestland: "46", "Møre og Romsdal": "15", Trøndelag: "50", Nordland: "18", Troms: "55", Finnmark: "56" };
  assert.deepEqual(Object.fromEntries(FYLKER.map((f) => [f.names[0], f.nr])), NR);
  assert.deepEqual(shapes.map((s) => s.key).sort(), Object.values(NR).sort());
  assert.equal(fylke("99"), null); assert.equal(navn("03"), "Oslo");
});

test("a place known to be in a county is in that shape, so no number is on the wrong one", () => {
  const PLACES: Record<string, [number, number]> = {
    "31": [11.11, 59.28], "03": [10.75, 59.95], "32": [11.17, 60.14], "34": [10.47, 61.12], "33": [9.65, 59.67], "39": [10.25, 59.25], "40": [9.1, 59.42], "42": [7.8, 58.4],
    "11": [5.75, 58.75], "46": [6.42, 60.63], "15": [7.7, 62.57], "50": [10.4, 63.35], "18": [14.14, 66.31], "55": [19.3, 69.0], "56": [25.5, 69.47],
  };
  for (const s of shapes) { assert.ok(geoContains(s.geo, PLACES[s.key]!), navn(s.key)); assert.ok(geoContains(s.geo, s.at), `${navn(s.key)}: its name stands on it`); }
});

test("the neighbours are the map's, both ways", () => {
  const next = neighbors(gs as never);
  gs.forEach((g, i) => assert.deepEqual([...fylke(g.properties.nr)!.next], next[i]!.map((j) => gs[j]!.properties.nr).sort(), navn(g.properties.nr)));
  for (const f of FYLKER) for (const n of f.next) assert.ok(fylke(n)!.next.includes(f.nr));
});

test("Innlandet alone has no coast, and Finnmark alone meets Russia", () => {
  const world = JSON.parse(readFileSync(new URL(import.meta.resolve("world-atlas/countries-50m.json")), "utf8"));
  // As points on the unit sphere, and only those near Norway: a look-up for each pair of points must be cheap.
  type V = [number, number, number];
  const vec = ([lon, lat]: [number, number]): V => { const r = Math.PI / 180, c = Math.cos(lat * r); return [c * Math.cos(lon * r), c * Math.sin(lon * r), Math.sin(lat * r)]; };
  const lines = (id: string): V[] => { const g = feature(world, world.objects.countries.geometries.find((x: { id: string }) => x.id === id)) as unknown as GeoJSON.Feature<GeoJSON.MultiPolygon | GeoJSON.Polygon>; return ((g.geometry.type === "Polygon" ? [g.geometry.coordinates] : g.geometry.coordinates).flat(2) as [number, number][]).filter(([lon, lat]) => lon > 3 && lon < 34 && lat > 57 && lat < 72).map(vec); };
  const km = (p: [number, number], line: V[]) => { const [x, y, z] = vec(p); let most = -1; for (const q of line) most = Math.max(most, x * q[0] + y * q[1] + z * q[2]); return Math.acos(Math.min(1, most)) * EARTH_KM; };
  const land = ["752", "246", "643"].flatMap(lines), russia = lines("643");
  const edge = new Map(gs.map((g) => [g.properties.nr, mesh(topo, layer, ((a: unknown, b: unknown) => a === b && a === g) as never).coordinates.flat() as [number, number][]]));
  // Every point of its outer edge lies on the way to Sweden; the others have some that do not. The two maps differ by a few kilometres.
  assert.deepEqual([...edge].filter(([, e]) => e.every((p) => km(p, land) < 25)).map(([nr]) => nr), ["34"]);
  assert.deepEqual([...edge].filter(([, e]) => e.some((p) => km(p, russia) < 5)).map(([nr]) => nr), ["56"]);
});

test("the facts: one line each, with where it was read, and no «largest» without saying of what", () => {
  for (const f of FYLKER) {
    assert.ok(f.fact.length <= 95 && f.fact.endsWith("."), `${f.names[0]}: ${f.fact.length}`);
    assert.match(f.source, /^https:\/\/snl\.no\/\S+$/); assert.ok(f.people >= 70_000 && f.people < 800_000);
  }
  assert.equal(new Set(FYLKER.map((f) => f.fact)).size, 15);
  // Read by hand and safe as they stand; any new one has to be looked at (note 43, §5).
  const SAFE = ["31", "42", "46", "55"], loose = /\b(størst|høyest|lengst|nordligst|sørligst|dypest)/i;
  assert.deepEqual(FYLKER.filter((f) => loose.test(f.fact)).map((f) => f.nr), SAFE);
  assert.match(SVALBARD.is, /ikke et fylke/);
});

test("the old names are those of the counties that became one", () => {
  assert.deepEqual(FYLKER.filter((f) => f.before).map((f) => `${f.names[0]} ${f.before!.year}: ${f.before!.names.join(", ")}`), [
    "Innlandet 2020: Hedmark, Oppland", "Agder 2020: Aust-Agder, Vest-Agder", "Vestland 2020: Hordaland, Sogn og Fjordane", "Trøndelag 2018: Sør-Trøndelag, Nord-Trøndelag"]);
});
