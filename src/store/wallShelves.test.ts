/**
 * Her own shelves on her wall (wallShelves.ts, schema v8).
 *
 *   node --test src/store/
 *
 * The migration test builds a v7 store with v7's SQL only, the shape of the live file the day
 * before this is deployed, and checks that opening it changes nothing she or her brother has.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openStore } from "./db.ts";
import { MIGRATIONS } from "./schema.ts";
import { crate, ensureProfile, setTracks, upsertAlbum, withdraw } from "./crate.ts";
import { block } from "./blocks.ts";
import { createProfile, pin } from "./profiles.ts";
import {
  MAX_WALL_SHELVES, createWallShelf, placeOnShelf, removeWallShelf, renameWallShelf, shelfName, wallShelves,
} from "./wallShelves.ts";

const KID = "child_a";
const SIS = "child_b";

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "platebunken-shelves-"));
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const uriOf = (n: number) => `qobuz://album/${n}`;

/** Her wall with records 1..n pinned, artists in reverse so alphabetical is not insertion order. */
function wall(n = 4) {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  for (let i = 1; i <= n; i++) {
    upsertAlbum(db, { uri: uriOf(i), provider: "qobuz", itemId: String(i), artist: `Artist ${9 - i}`, title: `Album ${i}`, explicit: false, coverProxyId: "c" });
    setTracks(db, uriOf(i), [{ n: 1, title: "One" }]);
    assert.equal(pin(db, SIS, uriOf(i)).ok, true);
  }
  return db;
}
const idOf = (r: ReturnType<typeof createWallShelf>) => { assert.equal(r.ok, true); return (r as { ok: true; id: number }).id; };

/* ── the migration ─────────────────────────────────────────────────────── */

function v7Store(path: string): void {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  for (let v = 0; v < 7; v++) db.exec(MIGRATIONS[v]!);
  db.exec("PRAGMA user_version = 7");
  const t = "2026-12-01T08:00:00.000Z";
  db.prepare(`INSERT INTO profile (id, label, created_at) VALUES (?, 'a', ?)`).run(KID, t);
  db.prepare(`INSERT INTO profile (id, label, created_at, gate, text_on, search_on) VALUES (?, 'b', ?, 'open-with-review', 1, 1)`).run(SIS, t);
  for (let n = 1; n <= 3; n++) {
    db.prepare(`INSERT INTO album (uri, provider, item_id, artist, title, cover_proxy_id, explicit, first_seen) VALUES (?, 'qobuz', ?, ?, ?, 'c', 0, ?)`)
      .run(uriOf(n), String(n), `Artist ${n}`, `Album ${n}`, t);
    db.prepare(`INSERT INTO track (album_uri, n, title) VALUES (?, 1, 'One')`).run(uriOf(n));
  }
  db.prepare(`INSERT INTO candidate (uri, source, suggested_at, decided_at, decision) VALUES (?, 'seed', ?, ?, 'approved')`).run(uriOf(1), t, t);
  db.prepare(`INSERT INTO approved (profile_id, uri, approved_at, position, released_at) VALUES (?, ?, ?, 0, ?)`).run(KID, uriOf(1), t, t);
  db.prepare(`INSERT INTO approved (profile_id, uri, approved_at, position, released_at) VALUES (?, ?, ?, 0, ?)`).run(SIS, uriOf(2), t, t);
  db.prepare(`INSERT INTO approved (profile_id, uri, approved_at, position, released_at, withdrawn_at) VALUES (?, ?, ?, 1, ?, ?)`).run(SIS, uriOf(3), t, t, t);
  db.prepare(`INSERT INTO manual_favourite (profile_id, album_uri, track_n, set_at) VALUES (?, ?, 1, ?)`).run(SIS, uriOf(2), t);
  db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, ?, ?, 1)`).run(SIS, uriOf(2), t);
  db.prepare(`INSERT INTO profile_setting (profile_id, key, value, updated_at) VALUES (?, 'theme', '"leire"', ?)`).run(SIS, t);
  db.prepare(`INSERT INTO block (kind, key, artist, blocked_at) VALUES ('artist', 'x', 'X', ?)`).run(t);
  db.close();
}

const dump = (db: DatabaseSync, table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
const version = (db: DatabaseSync) => Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);

test("v7 → v8: two new tables, and every row both children have is exactly as it was", () => {
  const path = join(scratch(), "platebunken.sqlite");
  v7Store(path);
  const before = new DatabaseSync(path, { readOnly: true });
  const tables = ["profile", "album", "candidate", "approved", "track", "play", "setting", "profile_setting", "manual_favourite", "listen", "flag", "block"];
  const snap = Object.fromEntries(tables.map((t) => [t, dump(before, t)]));
  before.close();

  const db = openStore(path);
  assert.equal(version(db), MIGRATIONS.length, "brought up to the current schema");
  for (const t of tables) assert.deepEqual(dump(db, t), snap[t], `${t} is untouched`);
  assert.deepEqual(wallShelves(db, SIS), [], "she starts with no shelves");
  assert.deepEqual(crate(db, SIS).map((s) => s.album?.uri ?? null), [uriOf(2), null], "her wall reads the same");
  // And the new tables work on a migrated file, not only on a fresh one.
  const id = idOf(createWallShelf(db, SIS, "Rolig"));
  assert.equal(placeOnShelf(db, SIS, uriOf(2), id), true);
  assert.deepEqual(wallShelves(db, SIS), [{ id, name: "Rolig", albums: [uriOf(2)] }]);
  db.close();

  const again = openStore(path);
  assert.equal(version(again), MIGRATIONS.length, "migrating twice is a no-op");
  assert.equal(wallShelves(again, SIS).length, 1);
  again.close();
});

/* ── names ─────────────────────────────────────────────────────────────── */

test("a shelf's name is hers to type: letters, numbers and a little punctuation, at most 24", () => {
  assert.equal(shelfName("Dansemusikk"), "Dansemusikk");
  assert.equal(shelfName("  Rolig   før  leggetid "), "Rolig før leggetid", "spaces are tidied");
  assert.equal(shelfName("Blåbærsyltetøy & sånn!"), "Blåbærsyltetøy & sånn!");
  assert.equal(shelfName("Topp 10"), "Topp 10");
  assert.equal(shelfName("a".repeat(24)), "a".repeat(24));
  for (const bad of ["", "   ", "a".repeat(25), "<b>fet</b>", "a\nb", "x=\"y\"", "💃", "!!!", 7, null, undefined, { name: "x" }]) {
    assert.equal(shelfName(bad), null, JSON.stringify(bad));
  }
});

/* ── shelves ───────────────────────────────────────────────────────────── */

test("she makes up to four shelves; the fifth is refused and a bad name makes none", () => {
  const db = wall();
  assert.equal(MAX_WALL_SHELVES, 4);
  assert.deepEqual(createWallShelf(db, SIS, "<script>"), { ok: false, error: "name" });
  for (const name of ["Dansemusikk", "Rolig", "Bil", "Jul"]) idOf(createWallShelf(db, SIS, name));
  assert.deepEqual(createWallShelf(db, SIS, "En til"), { ok: false, error: "full" });
  assert.deepEqual(wallShelves(db, SIS).map((s) => s.name), ["Dansemusikk", "Rolig", "Bil", "Jul"], "in the order she made them");
  assert.deepEqual(wallShelves(db, KID), [], "and they are hers alone");
});

test("a pinned record moves onto a shelf, to another, and off again; only records on her wall go on one", () => {
  const db = wall();
  const dans = idOf(createWallShelf(db, SIS, "Dansemusikk")), rolig = idOf(createWallShelf(db, SIS, "Rolig"));
  assert.equal(placeOnShelf(db, SIS, uriOf(1), dans), true);
  assert.equal(placeOnShelf(db, SIS, uriOf(2), dans), true);
  // Alphabetical by artist, like her wall: Artist 7 (album 2) before Artist 8 (album 1).
  assert.deepEqual(wallShelves(db, SIS)[0].albums, [uriOf(2), uriOf(1)]);
  assert.equal(placeOnShelf(db, SIS, uriOf(1), rolig), true, "moved: a record is on one shelf");
  assert.deepEqual(wallShelves(db, SIS).map((s) => s.albums), [[uriOf(2)], [uriOf(1)]]);
  assert.equal(placeOnShelf(db, SIS, uriOf(1), null), true);
  assert.deepEqual(wallShelves(db, SIS).map((s) => s.albums), [[uriOf(2)], []]);

  assert.equal(placeOnShelf(db, SIS, "qobuz://album/404", dans), false, "not on her wall");
  assert.equal(placeOnShelf(db, SIS, uriOf(3), 99), false, "no such shelf");
  assert.equal(placeOnShelf(db, KID, uriOf(1), dans), false, "her shelf is not his");
});

test("a record taken down leaves its shelf row, and is back on it when she hangs it up again; a blocked one is not shown", () => {
  const db = wall();
  const dans = idOf(createWallShelf(db, SIS, "Dansemusikk"));
  for (const n of [1, 2, 3]) placeOnShelf(db, SIS, uriOf(n), dans);
  withdraw(db, SIS, uriOf(2));
  block(db, { kind: "artist", artist: "Artist 6", title: null, uri: null }); // album 3
  assert.deepEqual(wallShelves(db, SIS)[0].albums, [uriOf(1)]);
  assert.equal(pin(db, SIS, uriOf(2)).ok, true);
  assert.deepEqual(wallShelves(db, SIS)[0].albums, [uriOf(2), uriOf(1)]);
});

test("a shelf is renamed, and taken away without taking any record off her wall", () => {
  const db = wall();
  const dans = idOf(createWallShelf(db, SIS, "Dansemusikk"));
  placeOnShelf(db, SIS, uriOf(1), dans);
  assert.equal(renameWallShelf(db, SIS, dans, "  Disko "), true);
  assert.equal(wallShelves(db, SIS)[0].name, "Disko");
  assert.equal(renameWallShelf(db, SIS, dans, "<i>"), false);
  assert.equal(renameWallShelf(db, SIS, 99, "Noe"), false);
  assert.equal(renameWallShelf(db, KID, dans, "Hans"), false);
  assert.equal(wallShelves(db, SIS)[0].name, "Disko");
  assert.equal(removeWallShelf(db, KID, dans), false);
  assert.equal(removeWallShelf(db, SIS, dans), true);
  assert.deepEqual(wallShelves(db, SIS), []);
  assert.equal(crate(db, SIS).filter((s) => s.album).length, 4, "her wall still has every record");
  // The place is free again, and the record is on no shelf.
  const ny = idOf(createWallShelf(db, SIS, "Ny"));
  assert.deepEqual(wallShelves(db, SIS), [{ id: ny, name: "Ny", albums: [] }]);
});
