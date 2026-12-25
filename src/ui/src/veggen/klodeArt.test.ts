import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { shapesOf } from "./klodeGeo.ts";
import { beside } from "./klodeArt.ts";

const shapes = [...shapesOf(createRequire(import.meta.url)("world-atlas/countries-50m.json"))], norway = shapes.find((s) => s.key === "578")!;
/** The shoelace, over every ring of a path made of M, L and Z. */
const areaOf = (d: string) => Math.abs(d.split("Z").filter(Boolean).reduce((sum, ring) => { const p = [...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const); return sum + p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; return a + (x * v - u * y) / 2; }, 0); }, 0));
const path = (svg: string, cls: string) => new RegExp(`${cls}" d="([^"]*)"`).exec(svg)?.[1] ?? "";

test("beside Norway a country has its true size: what the figures say, the picture says", () => {
  for (const [key, km2] of [["392", 377_974], ["404", 580_367], ["250", 543_940], ["076", 8_515_767]] as const) {
    const { svg } = beside(shapes.find((s) => s.key === key)!, norway, 380, 190), r = areaOf(path(svg, "it")) / areaOf(path(svg, "no")), want = km2 / 323_800;
    assert.ok(Math.abs(r / want - 1) < 0.14, `${key}: ${r.toFixed(2)} times on the picture, ${want.toFixed(2)} in the figures`);
  }
});

test("every country and area fits the picture, however large or small, and its name has room", () => {
  for (const s of shapes) {
    const { svg, at } = beside(s, norway, 380, 190);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, s.key);
    for (const m of svg.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) assert.ok(Number(m[1]) >= -1 && Number(m[1]) <= 381 && Number(m[2]) >= -1 && Number(m[2]) <= 191, `${s.key}: ${m[0]}`);
    assert.ok(at[0] >= 40 && at[1] <= 340 && at[1] - at[0] >= 84, `${s.key}: ${at}`);
  }
});
