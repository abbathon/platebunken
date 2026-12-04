/**
 * The record label (albumKind.ts): MA's type from a full lookup, else the track count, else
 * nothing; and the gate's albums carry it (openSearch.ts), from the answer or the kept lookup.
 *
 *   node --test src/server/albumKind.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { albumKind, isCompilationTitle, kindFromTracks, kindFromType, kindOf, useKeptTypes } from "./albumKind.ts";
import { anniversaryBase, isSoundtrackTitle, titleKey } from "./cards.ts";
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

test("a title that says compilation makes an LP Samling: the live Michael Jackson titles, and no false alarms", () => {
  // The titles Qobuz's full lookup calls "album" (live, 2026-12-04).
  assert.equal(albumKind("album", null, "The Essential Michael Jackson"), "samling");
  assert.equal(albumKind("album", null, "Number Ones"), "samling");
  assert.equal(kindOf("qobuz://album/x", "album", null, "Number Ones"), "samling");
  assert.equal(kindOf("qobuz://album/x", undefined, 14, "The Essential Michael Jackson"), "samling", "by track count too");
  for (const t of ["Greatest Hits", "Biggest Hits", "All the Hits", "Smash Hits", "Gold: Greatest Hits", "The Best of Bowie", "Best of the Beach Boys", "The Very Best of Elvis",
    "Essentials", "#1's", "#1s", "The Collection", "The Ultimate Collection", "Anthology", "Singles", "The Singles 1992–2003", "Number Ones (Remastered)"]) {
    assert.equal(isCompilationTitle(t), true, t);
  }
  for (const t of ["Thriller", "Thriller 25", "Bad", "Hits Different", "Gold", "Golden Hour", "Single Ladies", "Lonely Singles Club", "Collective Soul", "Essential Oils Are Fine"]) {
    assert.equal(isCompilationTitle(t), false, t);
  }
  // Only an LP is overruled ("Best of You" reads as a compilation; as a single it keeps its label), and no label comes from a title alone.
  assert.equal(albumKind("single", null, "Best of You"), "single");
  assert.equal(albumKind("ep", null, "Greatest Hits"), "ep");
  assert.equal(albumKind(undefined, null, "Greatest Hits"), null);
  assert.equal(albumKind("album", null, "Thriller"), "lp");
});

test("editions are one record: Super Deluxe, Anniversary, Remastered, Expanded; a bare number stays in the title", () => {
  assert.equal(titleKey("Thriller 25 Super Deluxe Edition"), titleKey("Thriller 25"));
  assert.equal(titleKey("Bad 25th Anniversary"), titleKey("Bad"));
  assert.equal(titleKey("Bad (25th Anniversary Edition)"), titleKey("Bad"));
  assert.equal(titleKey("Off the Wall (Expanded Edition)"), titleKey("Off the Wall"));
  assert.equal(titleKey("Dangerous - Special Edition"), titleKey("Dangerous"));
  assert.equal(titleKey("Abbey Road (Remastered 2009)"), titleKey("Abbey Road"));
  // An anniversary number folds only into a title the same set has, and only a round one.
  const keys = new Set(["thriller", "1989", "21", "frozen"].map(titleKey));
  assert.equal(anniversaryBase(titleKey("Thriller 40"), keys), titleKey("Thriller"));
  assert.equal(anniversaryBase(titleKey("Thriller 25"), keys), titleKey("Thriller"));
  assert.equal(anniversaryBase(titleKey("Thriller"), keys), titleKey("Thriller"));
  assert.equal(anniversaryBase(titleKey("Frozen 2"), keys), titleKey("Frozen 2"), "a sequel is not an anniversary");
  assert.equal(anniversaryBase(titleKey("25"), keys), titleKey("25"));
  assert.equal(anniversaryBase(titleKey("Bad 25"), keys), titleKey("Bad 25"), "no Bad in the set: left alone");
  for (const t of ["Michael: Songs From The Motion Picture", "Frozen (Original Motion Picture Soundtrack)", "Trolls Soundtrack", "Music from the Film", "The Lion King OST"])
    assert.equal(isSoundtrackTitle(t), true, t);
  for (const t of ["Thriller", "Music", "Motion", "Original Pirate Material", "Picture Book"])
    assert.equal(isSoundtrackTitle(t), false, t);
  assert.equal(titleKey("Rumours 2004 Remaster"), titleKey("Rumours"));
  assert.equal(titleKey("Thriller 40th Anniversary Super Deluxe Edition"), titleKey("Thriller"));
  // "Thriller 25" is its own release under its own title (the 2008 reissue): not "Thriller".
  assert.notEqual(titleKey("Thriller 25"), titleKey("Thriller"));
  assert.notEqual(titleKey("21"), titleKey("25"));
  assert.ok(titleKey("Deluxe").length > 0, "a title that is only an edition word keeps itself");
});
