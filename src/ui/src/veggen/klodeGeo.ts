/**
 * The globe's sums (note 30, §4): which country is under a finger and when that is unclear, which
 * lies that way for the arrow keys, how far it is from one border to another, and where the sun
 * stands. Everything on the sphere, in degrees [lon, lat]. No canvas and no page here
 * (klodeGeo.test.ts); klodeGlobe.ts draws and kloden.ts asks.
 */
import { geoArea, geoCentroid, geoContains, geoDistance, geoInterpolate } from "d3-geo";
import { feature } from "topojson-client";
import { landKey } from "./verdenLand.ts";

export type LonLat = [number, number];
type Ring = LonLat[];
type Geo = GeoJSON.Polygon | GeoJSON.MultiPolygon;

export const EARTH_KM = 6371.0088;
const RAD = Math.PI / 180;

export interface Shape {
  /** landKey: the same as Land.id. */
  key: string;
  geo: Geo;
  /** A circle around all of it, its far islands too (radians): what may be in view, or under a finger. */
  mid: LonLat; r: number;
  /** The land one thinks of, without the far islands: where to turn to, and how large it looks. */
  at: LonLat; span: number;
}

const polys = (g: Geo): Ring[][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as Ring[][];
const vec = ([lon, lat]: readonly number[]): [number, number, number] => { const c = Math.cos(lat! * RAD); return [c * Math.cos(lon! * RAD), c * Math.sin(lon! * RAD), Math.sin(lat! * RAD)]; };
const back = ([x, y, z]: readonly number[]): LonLat => [Math.atan2(y!, x!) / RAD, Math.atan2(z!, Math.hypot(x!, y!)) / RAD];

/** The middle of some points and the angle out to the farthest of them. */
function around(rings: readonly Ring[], mid?: LonLat): { mid: LonLat; r: number } {
  const pts = rings.flat().map(vec);
  if (!mid) { const s = pts.reduce((a, p) => [a[0]! + p[0], a[1]! + p[1], a[2]! + p[2]], [0, 0, 0]); mid = back(s); }
  const m = vec(mid); let least = 1;
  for (const p of pts) least = Math.min(least, p[0] * m[0] + p[1] * m[1] + p[2] * m[2]);
  return { mid, r: Math.acos(Math.max(-1, least)) };
}

export function shapeOf(key: string, geo: Geo): Shape {
  const all = polys(geo), outer = all.map((p) => p[0]!), ring = around(outer);
  const areas = all.length > 1 ? all.map((p) => geoArea({ type: "Polygon", coordinates: p })) : [1], big = Math.max(...areas);
  const main = all.filter((_, i) => areas[i]! >= big * 0.2);
  const at = geoCentroid({ type: "MultiPolygon", coordinates: main }) as LonLat;
  return { key, geo, ...ring, at, span: around(main.map((p) => p[0]!), at).r };
}

/** The shapes of a map (world-atlas), a few at a time: the detailed one is 100 000 points, and she may be turning the globe meanwhile. */
export function* shapesOf(topology: unknown): Generator<Shape> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const topo = topology as any;
  for (const g of topo.objects.countries.geometries) {
    if (!g.type) continue;
    const f = feature(topo, g) as unknown as GeoJSON.Feature<Geo, { name?: string }>;
    yield shapeOf(landKey({ id: g.id, properties: g.properties }), f.geometry);
  }
}

// ── an area drawn inside another country's shape (verdenLand.ts, AREAS) ──
/** Those of the country's own polygons that are the area (Krym is one by itself); null where the map has it in one piece with the rest. */
export function partOf(parent: Shape, ring: readonly LonLat[]): Geo | null {
  const within: GeoJSON.Polygon = { type: "Polygon", coordinates: [turned(ring)] };
  const mine = polys(parent.geo).filter((p) => geoContains(within, geoCentroid({ type: "Polygon", coordinates: p })));
  return mine.length && mine.length < polys(parent.geo).length ? { type: "MultiPolygon", coordinates: mine } : null;
}
/** The country without the pieces that are something else to her: France's border is not the one Fransk Guyana has with Brazil. */
export function withoutParts(parent: Shape, rings: readonly (readonly LonLat[])[]): Geo {
  const out = rings.map((r) => ({ type: "Polygon" as const, coordinates: [turned(r)] }));
  const left = polys(parent.geo).filter((p) => { const at = geoCentroid({ type: "Polygon", coordinates: p }); return !out.some((r) => geoContains(r, at)); });
  return left.length ? { type: "MultiPolygon", coordinates: left } : parent.geo;
}
/** A ring the way d3 wants it: the small side is the inside. */
export const turned = (ring: readonly LonLat[]): Ring => {
  const r = [...ring];
  return geoArea({ type: "Polygon", coordinates: [r] }) > 2 * Math.PI ? r.reverse() : r;
};

/** The country at a point on the ground, or null at sea. `rings`: areas asked for first, by the country they are drawn in. */
export function landAt(shapes: readonly Shape[], at: LonLat, rings: readonly { key: string; inside: string; ring: readonly LonLat[] }[] = []): string | null {
  for (const s of shapes) {
    if (geoDistance(s.mid, at) > s.r + 0.002 || !geoContains(s.geo, at)) continue;
    return rings.find((a) => a.inside === s.key && geoContains({ type: "Polygon", coordinates: [turned(a.ring)] }, at))?.key ?? s.key;
  }
  return null;
}

// ── a finger ─────────────────────────────────────────────────────────
export interface Near { key: string; px: number }
export type Project = (p: LonLat) => [number, number] | null;

/** Every country whose border is within `reach` pixels of a tap, the nearest first. `project` gives null for the far side. `perPx`: radians of ground in one pixel at the middle. */
export function nearTo(shapes: readonly Shape[], at: LonLat | null, tap: readonly [number, number], reach: number, project: Project, perPx: number): Near[] {
  const out: Near[] = [];
  // At the edge of the globe a pixel is more ground: three times as much is enough for what she can hit there.
  const wide = reach * perPx * 3;
  for (const s of shapes) {
    if (at && geoDistance(s.mid, at) > s.r + wide) continue;
    let best = Infinity;
    for (const p of polys(s.geo)) for (const ring of p) {
      let a: [number, number] | null = null;
      for (const c of ring) {
        const b = project(c);
        if (b) best = Math.min(best, a ? toSegment(tap, a, b) : Math.hypot(b[0] - tap[0], b[1] - tap[1]));
        a = b;
      }
    }
    if (best <= reach) out.push({ key: s.key, px: best });
  }
  return out.sort((x, y) => x.px - y.px);
}
function toSegment(p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** How sure a tap must be: no other border this near it. A finger covers more than it points at, a pen or an arrow does not. */
export const SURE_PX = { touch: 20, pen: 12, mouse: 8 } as const;
/** At sea a tap takes the nearest country within a centimetre. */
export const REACH_PX = 50;

/**
 * What a tap means. "zoom": two countries are too near each other here for one tap to say which; the
 * globe comes nearer and she taps again, and it was never a miss. Null: only sea.
 */
export function readTap(inside: string | null, near: readonly Near[], sure: number, canZoom: boolean): { hit: string } | "zoom" | null {
  if (inside) return canZoom && near.some((n) => n.key !== inside && n.px < sure) ? "zoom" : { hit: inside };
  const [a, b] = near;
  if (!a) return null;
  return canZoom && b && b.px - a.px < sure / 2 ? "zoom" : { hit: a.key };
}

// ── the arrow keys ───────────────────────────────────────────────────
export type Dir = "left" | "right" | "up" | "down";
const HEADING: Record<Dir, number> = { up: 0, right: 90, down: 180, left: -90 };

/** The way from one place to another, in degrees from north, clockwise: on a globe with north up it is the way on the screen too. */
export function bearing(a: LonLat, b: LonLat): number {
  const d = (b[0] - a[0]) * RAD, p = a[1] * RAD, q = b[1] * RAD;
  return Math.atan2(Math.sin(d) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) / RAD;
}

/** The next country that way: near, and as straight that way as can be. Null: none (it does not happen on a globe with more than a few). */
export function nextThatWay<T extends { key: string; at: LonLat }>(from: LonLat, dir: Dir, places: readonly T[], not = ""): T | null {
  let best: T | null = null, least = Infinity;
  for (const p of places) {
    if (p.key === not) continue;
    const d = geoDistance(from, p.at);
    if (d < 1e-6) continue;
    const off = Math.abs(((bearing(from, p.at) - HEADING[dir] + 540) % 360) - 180);
    if (off > 65) continue;
    const cost = d * (1 + (off / 38) ** 2);
    if (cost < least) { least = cost; best = p; }
  }
  return best;
}

// ── from border to border ────────────────────────────────────────────
/** A shape's outline as points on the unit sphere, none farther apart than STEP, so the nearest two points are as good as the nearest two edges. */
const STEP = 40 / EARTH_KM;
function outline(g: Geo): Float64Array {
  const out: number[] = [];
  for (const p of polys(g)) for (const ring of p) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1]!, b = ring[i]!, n = Math.ceil(geoDistance(a, b) / STEP), way = n > 1 ? geoInterpolate(a, b) : null;
    out.push(...vec(a));
    for (let k = 1; k < n; k++) out.push(...vec(way!(k / n)));
  }
  return Float64Array.from(out);
}

/** Kilometres between two countries where they are nearest. 0 for neighbours. Worked out when asked, and kept. */
export class Borders {
  #lines = new Map<string, Float64Array>();
  #km = new Map<string, number>();
  readonly #geo: (key: string) => Geo | null;
  constructor(geo: (key: string) => Geo | null) { this.#geo = geo; }

  #line(key: string): Float64Array | null {
    let l = this.#lines.get(key);
    if (!l) { const g = this.#geo(key); if (!g) return null; this.#lines.set(key, (l = outline(g))); }
    return l;
  }
  km(a: string, b: string): number | null {
    if (a === b) return 0;
    const id = a < b ? `${a}|${b}` : `${b}|${a}`, known = this.#km.get(id);
    if (known !== undefined) return known;
    const p = this.#line(a), q = this.#line(b);
    if (!p || !q) return null;
    let most = -1;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      for (let j = 0; j < q.length; j += 3) { const d = x * q[j]! + y * q[j + 1]! + z * q[j + 2]!; if (d > most) most = d; }
    }
    // Neighbours share the very points of their border; a few metres are the numbers' own.
    const km = Math.acos(Math.min(1, most)) * EARTH_KM, out = km < 1 ? 0 : km;
    this.#km.set(id, out);
    return out;
  }
}

/** Along the ground between two places, in kilometres. */
export const kmBetween = (a: LonLat, b: LonLat): number => geoDistance(a, b) * EARTH_KM;

// ── the sun ──────────────────────────────────────────────────────────
/** Where the sun stands straight overhead (the Astronomical Almanac's short formula: a hundredth of a degree, for this century). */
export function sunAt(at: Date): LonLat {
  const n = at.getTime() / 86_400_000 - 10957.5; // days from noon on 1 January 2000
  const g = (357.528 + 0.9856003 * n) * RAD, q = 280.46 + 0.9856474 * n;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD, lat = Math.asin(Math.sin(e) * Math.sin(l)) / RAD;
  const day = at.getTime() / 86_400_000 - 0.5; // the fraction since noon in Greenwich
  const eq = (((q - ra) % 360) + 540) % 360 - 180;
  return [(((-(day % 1) * 360 - eq) % 360) + 540) % 360 - 180, lat];
}
/** How high the sun stands at a place, in degrees, and whether it is on its way up. */
export function sunOver(at: LonLat, sun: LonLat): { height: number; rising: boolean } {
  return { height: 90 - geoDistance(at, sun) / RAD, rising: ((sun[0] - at[0] + 540) % 360) - 180 > 0 };
}

// ── how near to look ─────────────────────────────────────────────────
export const MAX_ZOOM = 12;
/** How much nearer an unclear tap brings her: two such taps, and every one of the forty can be hit. */
export const nearer = (zoom: number): number => Math.min(MAX_ZOOM, zoom < 1.6 ? 3.8 : zoom * 2.8);
/** The zoom that shows a country well, from the one she has: as little change as it takes. `r`: the globe's radius in pixels. */
export function zoomFor(span: number, r: number, now: number): number {
  const px = Math.max(0.0008, Math.sin(Math.min(span, Math.PI / 2))) * r;
  // At least 34 pixels from its middle to its edge, and at most two thirds of the way out.
  return Math.min(MAX_ZOOM, Math.max(1, Math.max(34 / px, Math.min(now, (r * 0.66) / px))));
}
