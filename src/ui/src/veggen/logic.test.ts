/**
 * Veggen's pure parts (logic.ts).
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, duration, elapsedNow, lightAt, lightFor, lineFor, listeningOrder, matchesShelf, progressOf } from "./logic.ts";
import type { ListenItem } from "./api.ts";

const at = (h: number, m = 0) => new Date(2026, 10, 29, h, m);

test("the wall is dusk from 19:00 to 07:00, and daylight in between", () => {
  assert.equal(lightAt(at(18, 59)), "dag");
  assert.equal(lightAt(at(19)), "kveld");
  assert.equal(lightAt(at(2)), "kveld");
  assert.equal(lightAt(at(6, 59)), "kveld");
  assert.equal(lightAt(at(7)), "dag");
  assert.equal(lightFor("?lys=kveld", at(12)), "kveld");
  assert.equal(lightFor("?lys=blah", at(12)), "dag");
});

test("times read the way a person says them", () => {
  assert.equal(clock(187), "3:07");
  assert.equal(clock(3729), "1:02:09");
  assert.equal(duration(80 * 60), "1 t 20 min");
  assert.equal(duration(2 * 3600), "2 t");
  assert.equal(duration(20), "1 min");
});

const item = (over: Partial<ListenItem>): ListenItem => ({
  uri: "x://a/1", kind: "audiobook", title: "T", sub: "", episode: null, position: 0, duration: null, cover: null, ...over,
});

test("the line under each kind of thing, and its resume bar", () => {
  assert.equal(lineFor(item({ kind: "radio" })), "Direkte");
  assert.equal(lineFor(item({ kind: "podcast", episode: "Del 3" })), "Del 3");
  assert.equal(lineFor(item({ kind: "podcast", episode: "Del 3", position: 30 })), "Fortsett · Del 3");
  assert.equal(lineFor(item({ sub: "Forfatter", duration: 5400 })), "Forfatter · 1 t 30 min");
  assert.equal(lineFor(item({ sub: "Forfatter", duration: 5400, position: 3600 })), "Fortsett · 30 min igjen");
  assert.equal(progressOf(item({ duration: 100, position: 25 })), 0.25);
  assert.equal(progressOf(item({ duration: 100 })), null);
});

test("what she is in the middle of comes first, the parent's order otherwise", () => {
  const a = item({ uri: "a" }), b = item({ uri: "b", position: 9 }), p = item({ uri: "p", kind: "podcast" });
  assert.deepEqual(listeningOrder([p], [a, b]).map((i) => i.uri), ["b", "a", "p"]);
});

test("the palette matches her shelves on every word, ignoring case and accents", () => {
  const it = item({ title: "Månetyven", sub: "NRK Super" });
  assert.equal(matchesShelf("manetyven", it), true);
  assert.equal(matchesShelf("super måne", it), true);
  assert.equal(matchesShelf("super sol", it), false);
  assert.equal(matchesShelf("  ", it), false);
});

test("the bar moves between polls only while playing, and stops at the end", () => {
  const np = { state: "playing" as const, uri: null, title: "", sub: "", track: null, elapsed: 10, duration: 12, cover: null };
  assert.equal(elapsedNow(np, 0, 1000), 11);
  assert.equal(elapsedNow(np, 0, 5000), 12);
  assert.equal(elapsedNow({ ...np, state: "paused" }, 0, 5000), 10);
});

// ── themes and rest (2026-11-29) ─────────────────────────────────────
import { IDLE_MS, TEMA, restFor, temaFor } from "./logic.ts";

test("her saved theme wins over the parent's default, and nonsense falls back to Puss", () => {
  assert.equal(temaFor(null, ""), "puss");
  assert.equal(temaFor(null, "?tema=salvie"), "salvie");
  assert.equal(temaFor("papir", "?tema=salvie"), "papir");
  assert.equal(temaFor("neon", "?tema=salvie"), "salvie");
  assert.equal(temaFor("neon", "?tema=disco"), "puss");
  assert.ok(TEMA.every((t) => t.id === t.id.toLowerCase() && t.name.length > 0));
  assert.equal(new Set(TEMA.map((t) => t.id)).size, TEMA.length);
});

test("the wall rests after a quiet minute: it drifts, or listens if something is playing", () => {
  assert.equal(restFor(IDLE_MS - 1, true, false), "awake");
  assert.equal(restFor(IDLE_MS, false, false), "drift");
  assert.equal(restFor(IDLE_MS, true, false), "lytt");
  // Never while she is in the middle of something: the palette or the theme picker.
  assert.equal(restFor(IDLE_MS * 5, true, true), "awake");
});
