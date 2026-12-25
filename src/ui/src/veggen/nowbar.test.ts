/**
 * The strip with what plays, under every room over her wall (nowbar.ts).
 *
 * A room is a page that fills the screen. Each must end above the strip, or its last row lies
 * behind it; a new room that forgets is caught here, not by her.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NOW_BAR } from "./nowbar.ts";

const here = dirname(fileURLToPath(import.meta.url));
const css = readdirSync(here).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(here, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");

/** Not rooms: under the strip, or above everything on purpose (her present, the alarm, the first-visit round, the veils). */
const NOT_ROOMS = new Set([".vg-scrim", ".vg-saver", ".vg-dusk", ".vg-dawn", ".vg-wake", ".gv", ".fs"]);

test("every page that fills the screen ends above the strip", () => {
  const full = [...css.matchAll(/(^|\})\s*([^{}@]+)\{([^{}]*position: fixed; inset: 0;[^{}]*)\}/g)].map((m) => m[2]!.trim());
  assert.ok(full.length >= 8, `found only ${full.length}: has the way rooms are written changed?`);
  const ends = css.match(/html\[data-now\] :is\(([^)]*)\) \{ bottom: var\(--now-h\); \}/)?.[1]!.split(",").map((s) => s.trim()) ?? [];
  // The games' room is zoomed as a whole, its lower edge too: the strip's height is given back unzoomed.
  if (/html\[data-now\] \.sp \{ bottom: calc\(var\(--now-h\) \/ var\(--room, 1\)\); \}/.test(css)) ends.push(".sp");
  for (const sel of full.filter((s) => !NOT_ROOMS.has(s))) assert.ok(ends.includes(sel), `${sel} would lie behind the strip`);
});

test("the strip is as tall in the styles as the rooms' own drawing believes", () => {
  assert.match(css, new RegExp(`html\\[data-now\\] \\{ --now-h: ${NOW_BAR}px;`));
  for (const f of ["arcade.ts", "synge.ts", "verden.ts"]) {
    const src = readFileSync(join(here, f), "utf8"), fit = src.slice(src.indexOf("function fit()"), src.indexOf("\n}\n", src.indexOf("function fit()")));
    assert.ok(fit.includes("roomHeight()") && !fit.includes("innerHeight"), f);
  }
});
