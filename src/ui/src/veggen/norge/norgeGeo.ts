/**
 * The map of Norway as sums: where each county lies on it, the views, what a tap means and where the arrow
 * keys go. No canvas and no page (norgeGeo.test.ts); norgeKart.ts draws.
 *
 * North is up and nothing is moved: the same orthographic projection as the globe, straight over the middle of
 * Norway, so the globe can fly here and the map take over. It is measured in kilometres, and a view is only a
 * scale and a place in the middle: the map is worked out once.
 */
import { geoOrthographic } from "d3-geo";
import { feature } from "topojson-client";
import { EARTH_KM, REACH_PX, SURE_PX, bearing, landAt, nearTo, nextThatWay, readTap, shapeOf, type Dir, type LonLat, type Shape } from "../klodeGeo.ts";
import { FYLKER, fylke } from "./norgeData.ts";

/** The map's size on the stage (verden.css, 1707 × 960). */
export const BREDDE = 820, HØYDE = 836;
export type XY = [number, number];
/** The game has the first two, and they stand still. The atlas has three steps, "hele", "del" and "nær", and the last two can be moved. */
export type Syn = "hele" | "sør" | "del" | "nær";
export const TRINN = ["hele", "del", "nær"] as const;
/** `k`: pixels to a kilometre; `x`, `y`: what is in the middle, in the map's kilometres. */
export interface Utsnitt { k: number; x: number; y: number }

const proj = geoOrthographic().rotate([-16.5, -65]).scale(EARTH_KM).translate([0, 0]).clipAngle(90).precision(0);
/** Kilometres east and south of 65° N 16.5° Ø. */
export const iKm = (p: LonLat): XY => proj(p) as XY;
export const påJorda = (p: XY): LonLat => proj.invert!(p) as LonLat;

type Lag = { objects: Record<string, { geometries: { properties: { nr: string } }[] }> };
export const fylkeFormer = (topo: unknown): Shape[] =>
  (topo as Lag).objects.N2000_fylker!.geometries.map((g) => shapeOf(g.properties.nr, (feature(topo as never, g as never) as unknown as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>).geometry));

export interface Ramme { x0: number; y0: number; x1: number; y1: number }
export function ramme(shapes: readonly Shape[]): Ramme {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const s of shapes) for (const p of (s.geo.type === "Polygon" ? [s.geo.coordinates] : s.geo.coordinates).flat(2)) {
    const [x, y] = iKm(p as LonLat);
    r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
  }
  return r;
}
/** Room under the coast in the south: that is where the signs for Oslo and Vestfold stand. */
const LUFT = 22, UNDER = 96;
function rundt(r: Ramme): Utsnitt {
  const k = Math.min((BREDDE - 2 * LUFT) / (r.x1 - r.x0), (HØYDE - LUFT - UNDER) / (r.y1 - r.y0));
  return { k, x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 + (UNDER - LUFT) / 2 / k };
}
/** Those the nearer view has room for. */
export const I_SØR: ReadonlySet<string> = new Set(FYLKER.filter((f) => f.del !== "Nord-Norge" && f.del !== "Trøndelag").map((f) => f.nr));
/** Pixels to a kilometre at the two steps that can be moved: 585 km across, and 180. */
export const NÆRT = { del: 1.4, nær: 4.5 } as const;
/** So far out at sea, or into Sweden, the middle of the map may lie: some of Norway is always there to go by. */
const UTENFOR_KM = { del: 90, nær: 35 } as const;
/** A view with this in the middle, or as near as it may come. `kyst`: points along Norway's coast and borders (kystpunkter). */
export function rundtPunkt(syn: "del" | "nær", [x, y]: XY, kyst: readonly XY[], inne: boolean): Utsnitt {
  const u = { k: NÆRT[syn], x, y }, r = UTENFOR_KM[syn];
  if (inne) return u;
  let best: XY | null = null, minst = Infinity;
  for (const p of kyst) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < minst) { minst = d; best = p; } }
  if (!best || minst <= r) return u;
  return { ...u, x: best[0] + ((x - best[0]) * r) / minst, y: best[1] + ((y - best[1]) * r) / minst };
}
export const kystpunkter = (shapes: readonly Shape[]): XY[] => shapes.flatMap((s) => (s.geo.type === "Polygon" ? [s.geo.coordinates] : s.geo.coordinates).flatMap((p) => p[0]!.filter((_, i) => i % 3 === 0).map((q) => iKm(q as LonLat))));

export const utsnittene = (shapes: readonly Shape[]): Record<"hele" | "sør", Utsnitt> => ({ hele: rundt(ramme(shapes)), sør: rundt(ramme(shapes.filter((s) => I_SØR.has(s.key)))) });

export const påKartet = (u: Utsnitt, p: LonLat): XY => { const [x, y] = iKm(p); return [BREDDE / 2 + (x - u.x) * u.k, HØYDE / 2 + (y - u.y) * u.k]; };
export const underPunkt = (u: Utsnitt, [x, y]: XY): LonLat => påJorda([(x - BREDDE / 2) / u.k + u.x, (y - HØYDE / 2) / u.k + u.y]);

// ── the two that are too small for a finger ──
/** Oslo and Vestfold: a sign out in the sea with a line in to the county. It is as good to press as the county. */
export const MERKER = ["39", "03"] as const;
/** What a finger needs, across and down. */
export const MERKE_B = 128, MERKE_H = 76;
/** The button for the other view, in the corner to the right: [x, y] of its top left (kloden.css). */
export const KNAPP = [500, 706] as const;
/** The middle of each sign: beside each other under the coast, Vestfold to the west as it is on the map, and clear of the button. */
export function merkePlass(u: Utsnitt, at: (nr: string) => LonLat): Record<(typeof MERKER)[number], XY> {
  const y = HØYDE - MERKE_H / 2 - 12, mid = Math.min((påKartet(u, at("39"))[0] + påKartet(u, at("03"))[0]) / 2 + 40, KNAPP[0] - MERKE_B - 8);
  return { "39": [mid - MERKE_B / 2 - 6, y], "03": [mid + MERKE_B / 2 + 6, y] };
}

/** Svalbard's own small map, top left, where there is only sea, and under the way back on a small screen: [x, y, width, height]. */
export const INNFELT = [18, 44, 206, 206] as const;

export type Treff = { hit: string } | "nærmere" | "grense" | "svalbard" | null;
/**
 * What a tap means. "nærmere": two counties are under the finger, and the nearer view can tell them apart; "grense":
 * they are, and it cannot. Neither is ever a miss. `merker`: the signs are there. `mål`: the map has no borders, so a
 * tap just outside the one she looks for is right: she cannot see where it ends.
 */
export function treff(shapes: readonly Shape[], syn: Syn, u: Utsnitt, xy: XY, by: "touch" | "pen" | "mouse", o: { merker: boolean; mål?: string }): Treff {
  const [ix, iy, iw, ih] = INNFELT;
  if (syn === "hele" && xy[0] >= ix && xy[0] <= ix + iw && xy[1] >= iy && xy[1] <= iy + ih) return "svalbard";
  if (o.merker) {
    const p = merkePlass(u, (nr) => shapes.find((s) => s.key === nr)!.at);
    for (const nr of MERKER) if (Math.abs(xy[0] - p[nr][0]) <= MERKE_B / 2 && Math.abs(xy[1] - p[nr][1]) <= MERKE_H / 2) return { hit: nr };
  }
  const at = underPunkt(u, xy), key = landAt(shapes, at), near = nearTo(shapes, at, xy, REACH_PX, (p) => påKartet(u, p), 1 / (u.k * EARTH_KM));
  if (o.mål && (key === o.mål || near.some((n) => n.key === o.mål && n.px < 26))) return { hit: o.mål };
  // On the whole map as sure as the seven large ones allow (Agder has 18 pixels). Nearer, she has more room to aim: half as sure is enough, and inside the two smallest less still, or no finger could hit them there.
  const r = readTap(key, near, syn === "hele" ? SURE_PX[by] * 0.7 : (MERKER as readonly (string | null)[]).includes(key) ? 4 : SURE_PX[by] / 2, true);
  if (r !== "zoom") return r;
  if (syn === "del") return "nærmere";
  return syn === "hele" && [key, ...near.map((n) => n.key)].some((k) => k && I_SØR.has(k)) ? "nærmere" : "grense";
}

/** The county a place belongs to: the one it lies in, or by the coast the nearest one. Null: far out at sea, or abroad. */
export const fylketVed = (shapes: readonly Shape[], p: LonLat): string | null => landAt(shapes, p) ?? nearTo(shapes, p, iKm(p), 25, iKm, 1 / EARTH_KM)[0]?.key ?? null;

/** The next county that way: a neighbour if one lies there, or else one that is not far off. Null: there is none. */
export function nesteFylke(shapes: readonly Shape[], from: string, dir: Dir): string | null {
  const her = shapes.find((s) => s.key === from), ved = fylke(from)?.next ?? [];
  if (!her) return null;
  return (nextThatWay(her.at, dir, shapes.filter((s) => ved.includes(s.key))) ?? nextThatWay(her.at, dir, shapes.filter((s) => s.key !== from && Math.hypot(...minus(iKm(s.at), iKm(her.at))) < 420)))?.key ?? null;
}
const minus = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];

const VEIER = ["nord", "nordøst", "øst", "sørøst", "sør", "sørvest", "vest", "nordvest"] as const;
/** Which way it is from one county to another, in a word. */
export const retning = (a: LonLat, b: LonLat): (typeof VEIER)[number] => VEIER[((Math.round(bearing(a, b) / 45) % 8) + 8) % 8]!;
