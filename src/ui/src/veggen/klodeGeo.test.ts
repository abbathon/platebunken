import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { geoDistance, geoOrthographic } from "d3-geo";
import { AREAS } from "./verdenLand.ts";
import { PLACES } from "./verdenData.ts";
import { Borders, EARTH_KM, MAX_ZOOM, bearing, kmBetween, landAt, nearTo, nearer, nextThatWay, partOf, readTap, shapesOf, SURE_PX, sunAt, sunOver, withoutParts, zoomFor, type LonLat, type Project } from "./klodeGeo.ts";
import { NORWAY_KM, roundKm } from "./klodeOrd.ts";

const map = createRequire(import.meta.url);
const far = [...shapesOf(map("world-atlas/countries-110m.json"))], by = new Map(far.map((s) => [s.key, s]));
const at = (cc: string) => PLACES[cc]!;
/** As the globe measures: without the pieces that have a name of their own (AREAS). */
const borders = new Borders((k) => (by.has(k) ? withoutParts(by.get(k)!, AREAS.filter((a) => a.inside === k).map((a) => a.ring)) : null));
const km = (a: string, b: string) => borders.km(at(a).id, at(b).id)!;

test("from border to border, the numbers the note measured (its 3100 km to the USA were from Svalbard, which has a name of its own here)", () => {
  for (const [a, b, want] of [["no", "is", 1000], ["in", "jp", 3100], ["cn", "jp", 600], ["kr", "jp", 200], ["no", "us", 4200], ["pl", "it", 450]] as const) assert.equal(roundKm(km(a, b)), want, `${a}–${b}`);
  for (const [a, b] of [["no", "se"], ["se", "fi"], ["us", "ca"], ["cz", "pl"], ["pt", "es"]] as const) assert.equal(km(a, b), 0, `${a} and ${b} are neighbours`);
  assert.equal(km("jp", "in"), km("in", "jp"), "the same both ways");
  assert.ok(km("dk", "se") > 0, "a strait is not a border");
  assert.ok(km("fr", "br") > 5000, "France is not next to Brazil");
  assert.equal(borders.km("578", "no such country"), null);
});

test("all 780 pairs of the forty fall in the five heats as the note has them", () => {
  const cc = Object.keys(PLACES), n = [0, 0, 0, 0, 0];
  cc.forEach((a, i) => cc.slice(i + 1).forEach((b) => { const d = km(a, b); n[d <= 0 ? 0 : d < 1000 ? 1 : d < 3000 ? 2 : d < 6000 ? 3 : 4]!++; }));
  assert.equal(n.reduce((x, y) => x + y), 780);
  assert.ok(n[0]! >= 28 && n[0]! <= 34 && n[1]! > 100 && n[4]! > 320, n.join(" "));
});

test("Norway is as long as we tell her", () => {
  const main = (by.get("578")!.geo.coordinates as LonLat[][][]).map((p) => p[0]!).sort((a, b) => b.length - a.length)[0]!;
  let long = 0; for (const p of main) for (const q of main) long = Math.max(long, geoDistance(p, q) * EARTH_KM);
  assert.ok(Math.abs(long - NORWAY_KM) < 80, `${long.toFixed(0)} km on the map`);
  assert.equal(Math.round(kmBetween([10.74, 59.91], [18.07, 59.33]) / 10) * 10, 420, "Oslo to Stockholm");
});

test("a point on the ground is in the country it is in, and an area is asked for before the country it is drawn in", () => {
  const rings = AREAS.map((a) => ({ key: a.land.id, inside: a.inside, ring: a.ring }));
  assert.equal(landAt(far, [10.74, 60.2], rings), "578"); assert.equal(landAt(far, [2.35, 48.9], rings), "250"); assert.equal(landAt(far, [-30, 40], rings), null);
  assert.equal(landAt(far, [34.3, 45.3], rings), "Krym"); assert.equal(landAt(far, [34.3, 45.3]), "643", "that is how the map has it");
  assert.equal(landAt(far, [37.6, 55.7], rings), "643");
  for (const a of AREAS) assert.ok(by.has(a.inside) || /^\d{3}$/.test(a.inside), a.land.name);
});

test("Krym is a piece of its own on the map, so it can be drawn by itself", () => {
  const krim = AREAS.find((a) => a.land.id === "Krym")!, part = partOf(by.get("643")!, krim.ring);
  assert.equal(part?.coordinates.length, 1);
  assert.equal(partOf(by.get("250")!, krim.ring), null, "nothing of France");
});

const view = (lon: number, lat: number, zoom = 1) => {
  const p = geoOrthographic().rotate([-lon, -lat, 0]).translate([370, 370]).scale(368 * zoom), mid: LonLat = [lon, lat];
  const project: Project = (c) => (geoDistance(c, mid) < Math.PI / 2 - 0.01 ? p(c) as [number, number] : null);
  return { tap: (c: LonLat, sure: number, dx = 0) => {
    const [x, y] = p(c)!, xy = [x + dx, y] as [number, number], ground = p.invert!(xy) as LonLat;
    return readTap(landAt(far, ground), nearTo(far, ground, xy, 50, project, 1 / (368 * zoom)), sure, zoom < MAX_ZOOM);
  } };
};

test("a finger in the middle of a big country is an answer; in Europe the globe comes nearer first", () => {
  assert.deepEqual(view(134, -25).tap([134, -25], 30), { hit: "036" });
  assert.deepEqual(view(-52, -10).tap([-52, -10], 30), { hit: "076" });
  for (const cc of ["be", "nl", "ch", "at", "cz", "hu"]) assert.equal(view(10, 50).tap(at(cc).at, 30), "zoom", cc);
  assert.deepEqual(view(2.5, 46.5).tap([2.5, 46.5], 8), { hit: "250" }, "an arrow points at one thing");
});

test("a tap beside an island takes the island; far out at sea it takes nothing", () => {
  assert.deepEqual(view(-19, 60).tap([-19, 62.9], 30), { hit: "352" });
  assert.equal(view(-140, 0).tap([-140, 0], 30), null);
});

test("each of the forty is answered by a finger on it, after coming nearer twice at most", () => {
  for (const [cc, p] of Object.entries(PLACES)) {
    // Three of the pins stand outside their own country on this map; and the middle of Vietnam, a bow, is in Laos.
    const on: LonLat = cc === "vn" ? [108.3, 13.5] : landAt(far, p.at) === p.id ? p.at : by.get(p.id)!.at;
    let z = 1, taps = 1, got = view(...on, z).tap(on, SURE_PX.touch);
    while (got === "zoom") { z = nearer(z); taps++; got = view(...on, z).tap(on, SURE_PX.touch); }
    assert.deepEqual(got, { hit: p.id }, cc); assert.ok(taps <= 3, `${cc}: ${taps} taps`);
  }
});

test("the arrow keys reach every country on the globe, and go the way they point", () => {
  const start = by.get("578")!, seen = new Set([start.key]), queue = [start];
  for (let s = queue.shift(); s; s = queue.shift()) for (const d of ["left", "right", "up", "down"] as const) {
    const n = nextThatWay(s.at, d, far, s.key);
    if (n && !seen.has(n.key)) { seen.add(n.key); queue.push(n); }
  }
  assert.deepEqual(far.filter((s) => !seen.has(s.key)).map((s) => s.key), []);
  assert.equal(nextThatWay(start.at, "right", far, start.key)!.key, "752", "east of Norway is Sweden");
  assert.equal(nextThatWay(by.get("724")!.at, "left", far, "724")!.key, "620", "west of Spain is Portugal");
  assert.equal(nextThatWay(by.get("124")!.at, "down", far, "124")!.key, "840", "south of Canada is the USA");
  assert.ok(Math.abs(bearing([0, 0], [0, 10])) < 1e-9 && Math.abs(bearing([0, 0], [10, 0]) - 90) < 1e-9);
});

test("the sun is where the almanac has it", () => {
  const near = (iso: string, lon: number, lat: number) => { const [x, y] = sunAt(new Date(iso)); assert.ok(Math.abs(x - lon) < 0.4 && Math.abs(y - lat) < 0.15, `${iso}: ${x.toFixed(2)}, ${y.toFixed(2)}`); };
  near("2026-03-20T14:46:00Z", -39.6, 0); near("2026-06-21T12:00:00Z", 0.45, 23.44); near("2026-12-21T12:00:00Z", -0.5, -23.44); near("2026-11-03T12:00:00Z", -4.1, -15.1);
  const noon = sunOver([10.74, 59.91], sunAt(new Date("2026-12-25T11:17:00Z")));
  assert.ok(noon.height > 6 && noon.height < 7.2, `Oslo at noon on Christmas Day: ${noon.height.toFixed(1)}°`);
  assert.ok(sunOver([10.74, 59.91], sunAt(new Date("2026-12-25T08:00:00Z"))).rising); assert.ok(!sunOver([10.74, 59.91], sunAt(new Date("2026-12-25T15:00:00Z"))).rising);
  assert.ok(sunOver([139.7, 35.7], sunAt(new Date("2026-12-25T12:34:00Z"))).height < -40, "night in Tokyo");
});

test("a small country brings the globe nearer, a big one takes it back, and one that fits leaves it alone", () => {
  assert.ok(zoomFor(by.get("124")!.span, 368, 6) < 2);
  assert.ok(zoomFor(by.get("442")!.span, 368, 1) > 8); assert.equal(zoomFor(by.get("380")!.span, 368, 2), 2);
  for (const s of far) { const z = zoomFor(s.span, 368, 1); assert.ok(z >= 1 && z <= MAX_ZOOM); }
});
