/**
 * The record label (albumKind.ts): MA's type from a full lookup, else the track count, else
 * nothing; and the gate's albums carry it (openSearch.ts), from the answer or the kept lookup.
 *
 *   node --test src/server/albumKind.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { albumKind, kindFromTracks, kindFromType, kindOf, useKeptTypes } from "./albumKind.ts";
import type { Album } from "../ma/types.ts";

test("MA's type when it says something: album LP, single, EP, compilation Samling, live and soundtrack LP", () => {
  assert.equal(kindFromType("album"), "lp");
  assert.equal(kindFromType("Album"), "lp");
  assert.equal(kindFromType("single"), "single");
  assert.equal(kindFromType("ep"), "ep");
  assert.equal(kindFromType("compilation"), "samling");
  assert.equal(kindFromType("live"), "lp");
  assert.equal(kindFromType("soundtrack"), "lp");
  for (const t of ["unknown", "", undefined, null, 3, "mixtape"]) assert.equal(kindFromType(t), null, String(t));
});

test("else the track count: 1–3 single, 4–6 EP, 7+ LP; none or unknown is no label", () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 19].map((n) => kindFromTracks(n)), ["single", "single", "single", "ep", "ep", "lp", "lp"]);
  for (const n of [0, -1, null, undefined, Number.NaN]) assert.equal(kindFromTracks(n), null, String(n));
});

test("the rule: the type wins over the count, the count stands in for 'unknown', else null", () => {
  assert.equal(albumKind("single", 12), "single");
  assert.equal(albumKind("unknown", 12), "lp");
  assert.equal(albumKind("unknown", 5), "ep");
  assert.equal(albumKind("unknown"), null);
  assert.equal(albumKind(undefined, 0), null);
});

test("kindOf reads the kept full lookup when the answer in hand says 'unknown', and never asks for more", () => {
  const kept: Record<string, string> = { "q://album/1": "single", "q://album/2": "unknown" };
  useKeptTypes((u) => kept[u]);
  try {
    assert.equal(kindOf("q://album/1", "unknown"), "single");
    assert.equal(kindOf("q://album/1", "album"), "lp", "the answer in hand says something: it wins");
    assert.equal(kindOf("q://album/2", "unknown", 14), "lp");
    assert.equal(kindOf("q://album/3"), null);
  } finally {
    useKeptTypes(() => undefined);
  }
});

test("the gate's albums carry their label: from the answer, else the kept lookup, else none", async () => {
  const { openStore } = await import("../store/db.ts");
  const { gateAlbums, forgetSearches } = await import("./openSearch.ts");
  const { policyFor } = await import("./gate.ts");
  forgetSearches();
  const db = openStore(":memory:");
  const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
  const alb = (id: string, type?: string): Album => ({
    item_id: id, provider: "qobuz", uri: `qobuz://album/${id}`, name: `Title ${id}`, version: "",
    ...(type ? { album_type: type } : {}),
    artists: [{ item_id: "ar", name: "Artist" }], metadata: { images: [image], explicit: false },
  });
  useKeptTypes((u) => (u === "qobuz://album/k" ? "compilation" : undefined));
  try {
    const out = gateAlbums(db, "kid", policyFor("open-with-review", "marked"), [alb("a", "album"), alb("s", "single"), alb("k", "unknown"), alb("u", "unknown")], new Set(), 10);
    assert.deepEqual(out.map((a) => [a.uri, a.kind]), [["qobuz://album/a", "lp"], ["qobuz://album/s", "single"], ["qobuz://album/k", "samling"], ["qobuz://album/u", null]]);
  } finally {
    useKeptTypes(() => undefined);
  }
});
