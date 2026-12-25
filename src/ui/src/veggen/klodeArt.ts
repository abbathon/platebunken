/**
 * Two countries beside each other in the same scale: how big a country is says itself when Norway stands
 * next to it. Each is laid flat about its own middle with its true area (Lambert), so Greenland and
 * Kenya are as large as they are and not as a wall map makes them. Pure: SVG as text (klodeArt.test.ts).
 */
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from "d3-geo";
import type { LonLat, Shape } from "./klodeGeo.ts";

/** The land as one thinks of it: no specks, and nothing on the other side of the earth. Norway without Svalbard, for that is the Norway she knows by its shape. */
function body(s: Shape): GeoJSON.MultiPolygon {
  const all = (s.geo.type === "Polygon" ? [s.geo.coordinates] : s.geo.coordinates), areas = all.map((p) => geoArea({ type: "Polygon", coordinates: p })), big = Math.max(...areas);
  return { type: "MultiPolygon", coordinates: all.filter((p, i) => {
    if (areas[i] === big) return true;
    const at = geoCentroid({ type: "Polygon", coordinates: p });
    return areas[i]! > big * 0.012 && geoDistance(at, s.at) < 0.8 && !(s.key === "578" && at[1] > 73);
  }) };
}

interface Flat { path(k: number, x: number, y: number): string; w: number; h: number; x0: number; y0: number }
function flat(s: Shape): Flat {
  const geo = body(s), at = geoCentroid(geo) as LonLat, proj = geoAzimuthalEqualArea().rotate([-at[0], -at[1]]).precision(0).translate([0, 0]).scale(1000), draw = geoPath(proj).digits(1), [[x0, y0], [x1, y1]] = draw.bounds(geo);
  return { w: x1 - x0, h: y1 - y0, x0, y0, path(k, x, y) { proj.scale(1000 * k).translate([x - x0 * k, y - y0 * k]); return draw(geo) ?? ""; } };
}

/** One country alone, for home. */
export function alone(a: Shape, w: number, h: number): string {
  const f = flat(a), k = Math.min(h / f.h, w / f.w);
  return `<svg viewBox="-4 -4 ${w + 8} ${h + 8}" width="${w + 8}" height="${h + 8}" aria-hidden="true"><path class="kl-sil kl-sil--it" d="${f.path(k, (w - f.w * k) / 2, h - f.h * k)}"/></svg>`;
}

export interface Beside { svg: string; /** Where each one's middle is, across, for its name. */ at: [number, number] }
/** `a` and `b` in one picture, `w` × `h`, standing on the same line. A country too small to see is a dot. */
export function beside(a: Shape, b: Shape, w: number, h: number): Beside {
  const p = flat(a), q = flat(b), least = 84, gap = 26;
  // As large as both can be; a name needs its room, so a dot takes some width too.
  let k = Math.min(h / Math.max(p.h, q.h), (w - gap) / (p.w + q.w));
  for (let i = 0; i < 12; i++) { const need = Math.max(least, p.w * k) + Math.max(least, q.w * k) + gap; if (need <= w) break; k *= Math.max(0.6, (w - gap - least) / Math.max(1, need - gap - least)); }
  const pw = Math.max(least, p.w * k), qw = Math.max(least, q.w * k), left = (w - pw - gap - qw) / 2, at: [number, number] = [left + pw / 2, left + pw + gap + qw / 2];
  const one = (f: Flat, x: number, cls: string) => (Math.max(f.w, f.h) * k < 5
    ? `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${h - 4}" r="3"/>` : `<path class="${cls}" d="${f.path(k, x - (f.w * k) / 2, h - f.h * k)}"/>`);
  return { svg: `<svg viewBox="-4 -4 ${w + 8} ${h + 8}" width="${w + 8}" height="${h + 8}" aria-hidden="true">${one(p, at[0], "kl-sil kl-sil--it")}${one(q, at[1], "kl-sil kl-sil--no")}</svg>`, at };
}
