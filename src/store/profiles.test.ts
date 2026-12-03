/**
 * Profiles: one server, a gate per child (docs/plans/2026-11-29-studio-and-sibling.md §5).
 *
 *   node --test src/store/
 *
 * The first test is the one that matters most. Schema v7 is the first migration to run on a
 * store that has a real child's crate in it AND changes what a profile is, so it is proven
 * against a v6 database built the way the live one was built — not against a fresh one, where
 * "nothing changed" is trivially true.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MIGRATIONS } from "./schema.ts";
import { openStore } from "./db.ts";
import {
  approve, crate, crateAlphabetical, ensureProfile, release, setTracks, settings, suggest, upsertAlbum,
  type AlbumInput,
} from "./crate.ts";
import {
  createProfile, getProfile, listProfiles, pin, profileSettings, setExplicitFilter, setProfileGate, setProfileSettings,
} from "./profiles.ts";
import { artistKey, blockList, blocks, block, unblock } from "./blocks.ts";

const KID = "child_a";
const SIS = "child_b";

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "platebunken-profiles-"));
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const album = (n: number, over: Partial<AlbumInput> = {}): AlbumInput => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 1990 + n, coverProxyId: `cover-${n}`,
  ...over,
});

/**
 * A v6 store, written with v6's SQL only — the shape of the live deployment's file the day
 * before this branch is deployed. Raw SQL rather than the store's functions, because those
 * functions are v7 code now and would prove nothing about what v6 left behind.
 */
function v6Store(path: string): void {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  for (let v = 0; v < 6; v++) db.exec(MIGRATIONS[v]!);
  db.exec("PRAGMA user_version = 6");
  const t = "2026-11-01T08:00:00.000Z";
  db.prepare(`INSERT INTO profile (id, label, created_at) VALUES (?, ?, ?)`).run(KID, "label", t);
  for (let n = 1; n <= 4; n++) {
    db.prepare(
      `INSERT INTO album (uri, provider, item_id, artist, title, year, cover_proxy_id, explicit, first_seen)
       VALUES (?, 'qobuz', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(`qobuz://album/${n}`, String(n), `Artist ${n}`, `Album ${n}`, 1990 + n, `c${n}`, n === 2 ? 1 : null, t);
    db.prepare(`INSERT INTO track (album_uri, n, title) VALUES (?, 1, 'One')`).run(`qobuz://album/${n}`);
    db.prepare(`INSERT INTO candidate (uri, source, suggested_at, decided_at, decision) VALUES (?, 'seed', ?, ?, 'approved')`)
      .run(`qobuz://album/${n}`, t, t);
  }
  // Positions 0, 1, 2 released, 1 withdrawn; album 4 approved and waiting.
  for (let n = 1; n <= 3; n++) {
    db.prepare(`INSERT INTO approved (profile_id, uri, approved_at, position, released_at, withdrawn_at, recommended)
                VALUES (?, ?, ?, ?, ?, ?, 0)`)
      .run(KID, `qobuz://album/${n}`, t, n - 1, t, n === 2 ? t : null);
  }
  db.prepare(`INSERT INTO approved (profile_id, uri, approved_at, recommended) VALUES (?, ?, ?, 1)`)
    .run(KID, "qobuz://album/4", t);
  db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, 'qobuz://album/1', ?, 1)`).run(KID, t);
  db.prepare(`INSERT INTO setting (key, value, updated_at) VALUES ('theme', '"skog"', ?), ('playerId', '"p-1"', ?)`).run(t, t);
  db.prepare(`INSERT INTO manual_favourite (profile_id, album_uri, track_n, set_at) VALUES (?, 'qobuz://album/1', 1, ?)`).run(KID, t);
  db.prepare(`INSERT INTO listen (profile_id, album_uri, started_at, heard_sec, completed, deliberate)
              VALUES (?, 'qobuz://album/1', ?, 120, 1, 1)`).run(KID, t);
  db.close();
}

const dump = (db: DatabaseSync, table: string) =>
  db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();

test("v6 → v7: every row the child has stays exactly as it was, and he keeps the approval gate", () => {
  const path = join(scratch(), "platebunken.sqlite");
  v6Store(path);

  const before = new DatabaseSync(path, { readOnly: true });
  const tables = ["album", "candidate", "approved", "track", "play", "setting", "manual_favourite", "listen", "flag"];
  const snap = Object.fromEntries(tables.map((t) => [t, dump(before, t)]));
  before.close();

  const db = openStore(path);
  assert.equal(Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version), MIGRATIONS.length, "brought up to the current schema");
  for (const t of tables) assert.deepEqual(dump(db, t), snap[t], `${t} is untouched`);

  const p = getProfile(db, KID)!;
  assert.equal(p.gate, "approval", "the existing child keeps the full approval gate");
  assert.equal(p.text, false);
  assert.equal(p.search, false);
  assert.equal(p.explicitFilter, "marked", "the column default; advisory for an approval profile");
  assert.equal(p.label, "label", "and his label is not rewritten");

  // His settings are still read from where they always were, so nothing is copied — and a
  // rollback to 0.8.0 still sees every change made after the upgrade.
  assert.deepEqual(settings(db), { theme: "skog", playerId: "p-1" });
  assert.equal(dump(db, "profile_setting").length, 0);
  assert.equal(blocks(db).length, 0, "the block list starts empty, so nothing is filtered");

  // And the crate reads the same: positions 0 and 2, the withdrawn slot still empty.
  assert.deepEqual(crate(db, KID).map((s) => s.album?.uri ?? null), ["qobuz://album/1", null, "qobuz://album/3"]);
  db.close();
});

test("migrating twice is a no-op", () => {
  const path = join(scratch(), "platebunken.sqlite");
  v6Store(path);
  openStore(path).close();
  const db = openStore(path);
  assert.equal(Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version), MIGRATIONS.length, "brought up to the current schema");
  assert.equal(getProfile(db, KID)!.gate, "approval");
  db.close();
});

/* ── the gate, in the database ─────────────────────────────────────────── */

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}

test("ensureProfile still makes an approval profile, so a fresh deployment is today's product", () => {
  const db = store();
  assert.equal(getProfile(db, KID)!.gate, "approval");
  assert.deepEqual(listProfiles(db).map((p) => [p.id, p.gate]), [[KID, "approval"], [SIS, "open-with-review"]]);
});

test("re-running ensureProfile does not reset a profile's gate or switches", () => {
  const db = store();
  ensureProfile(db, SIS, "relabelled");
  const p = getProfile(db, SIS)!;
  assert.equal(p.gate, "open-with-review");
  assert.equal(p.search, true);
  assert.equal(p.label, "relabelled");
});

test("an approval profile's crate cannot be written past the review queue, even in raw SQL", () => {
  const db = store();
  upsertAlbum(db, album(1, { explicit: false }));
  assert.throws(
    () => db.prepare(`INSERT INTO approved (profile_id, uri, approved_at) VALUES (?, ?, 'x')`).run(KID, album(1).uri),
    /review queue/,
  );
  // An undecided candidacy is not enough either: it has to have been approved.
  suggest(db, album(1).uri, "similar");
  assert.throws(
    () => db.prepare(`INSERT INTO approved (profile_id, uri, approved_at) VALUES (?, ?, 'x')`).run(KID, album(1).uri),
    /review queue/,
  );
  approve(db, KID, album(1).uri);
});

const rawInsert = (db: ReturnType<typeof store>, profile: string, uri: string) =>
  db.prepare(`INSERT INTO approved (profile_id, uri, approved_at) VALUES (?, ?, 'x')`).run(profile, uri);

test("an open profile is created with the marked filter", () => {
  assert.equal(getProfile(store(), SIS)!.explicitFilter, "marked");
});

test("marked (the default): the wall refuses a marked-explicit album even in raw SQL, takes an unmarked one", () => {
  const db = store();
  upsertAlbum(db, album(1, { explicit: true }));
  upsertAlbum(db, album(2));                       // unmarked
  assert.throws(() => rawInsert(db, SIS, album(1).uri), /explicit/);
  rawInsert(db, SIS, album(2).uri);
});

test("strict: the wall refuses an explicit or unmarked album, even in raw SQL", () => {
  const db = store();
  setExplicitFilter(db, SIS, "strict");
  upsertAlbum(db, album(1, { explicit: true }));
  upsertAlbum(db, album(2));                       // unknown: absent is never clean
  for (const n of [1, 2]) assert.throws(() => rawInsert(db, SIS, album(n).uri), /explicit/);
});

test("off: the trigger checks nothing about explicit", () => {
  const db = store();
  setExplicitFilter(db, SIS, "off");
  upsertAlbum(db, album(1, { explicit: true }));
  rawInsert(db, SIS, album(1).uri);
});

test("the filter is the parent's: kept across a profile update that does not name it, refused when unknown", () => {
  const db = store();
  setExplicitFilter(db, SIS, "strict");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  assert.equal(getProfile(db, SIS)!.explicitFilter, "strict");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", explicitFilter: "off" });
  assert.equal(getProfile(db, SIS)!.explicitFilter, "off");
  assert.throws(() => createProfile(db, { id: SIS, label: "x", gate: "open-with-review", explicitFilter: "loose" as never }));
  assert.throws(() => db.prepare(`UPDATE profile SET explicit_filter = 'loose' WHERE id = ?`).run(SIS), /CHECK/);
  assert.equal(setExplicitFilter(db, "nobody", "off"), false);
});

/* ── pinning ─────────────────────────────────────────────────────────── */

test("an open profile pins a clean album to her own wall, and it is there at once", () => {
  const db = store();
  upsertAlbum(db, album(1, { explicit: false }));
  upsertAlbum(db, album(2, { explicit: false }));
  assert.deepEqual(pin(db, SIS, album(2).uri), { ok: true });
  assert.deepEqual(pin(db, SIS, album(1).uri), { ok: true });
  assert.deepEqual(crate(db, SIS).map((s) => s.album?.uri), [album(2).uri, album(1).uri], "append-only, in pin order");
  assert.deepEqual(crateAlphabetical(db, SIS).map((a) => a.uri), [album(1).uri, album(2).uri]);
  assert.equal(crate(db, KID).length, 0, "and her brother's crate does not notice");
});

test("pinning twice is one pin; pinning a withdrawn one puts it back in its own slot", () => {
  const db = store();
  upsertAlbum(db, album(1, { explicit: false }));
  pin(db, SIS, album(1).uri);
  assert.deepEqual(pin(db, SIS, album(1).uri), { ok: true });
  assert.equal(crate(db, SIS).length, 1);
  db.prepare(`UPDATE approved SET withdrawn_at = 'x' WHERE profile_id = ?`).run(SIS);
  assert.deepEqual(pin(db, SIS, album(1).uri), { ok: true });
  assert.deepEqual(crate(db, SIS).map((s) => [s.position, s.album?.uri]), [[0, album(1).uri]]);
});

test("pin refuses an approval profile, an unknown album and (strict) an unclean one, in words", () => {
  const db = store();
  setExplicitFilter(db, SIS, "strict");
  upsertAlbum(db, album(1, { explicit: false }));
  upsertAlbum(db, album(2, { explicit: null }));
  assert.equal(pin(db, KID, album(1).uri).ok, false, "his crate has only one door, and it is not this");
  assert.equal(crate(db, KID).length, 0);
  assert.equal(pin(db, SIS, "qobuz://album/404").ok, false);
  assert.equal(pin(db, SIS, album(2).uri).ok, false);
  assert.equal(pin(db, "nobody", album(1).uri).ok, false);
});

test("the approval profile's release still works beside an open profile", () => {
  const db = store();
  const a = album(1, { explicit: true });
  upsertAlbum(db, a);
  setTracks(db, a.uri, [{ n: 1, title: "One" }]);
  suggest(db, a.uri, "seed");
  approve(db, KID, a.uri);   // explicit is advisory for him — a person decided
  assert.equal(release(db, KID, 1).length, 1);
});

test("a profile's gate can be changed, and only to a known policy", () => {
  const db = store();
  setProfileGate(db, SIS, "approval");
  assert.equal(getProfile(db, SIS)!.gate, "approval");
  assert.throws(() => setProfileGate(db, SIS, "anything" as never));
});

/* ── per-profile settings ─────────────────────────────────────────────── */

test("a second profile's settings are its own, and never touch the default profile's", () => {
  const db = store();
  setProfileSettings(db, SIS, { theme: "hav", playerId: "her-room" });
  assert.deepEqual(profileSettings(db, SIS), { theme: "hav", playerId: "her-room" });
  assert.deepEqual(settings(db), {}, "the old global table is the default profile's, and it is untouched");
  assert.deepEqual(profileSettings(db, KID), {}, "nor does it leak sideways");
});

/* ── the block list ───────────────────────────────────────────────────── */

test("an artist block matches the artist however a catalogue spells it", () => {
  const db = store();
  block(db, { kind: "artist", artist: "The Beatles" });
  const b = blockList(db);
  assert.equal(b.isBlocked({ artist: "Beatles", title: "Help!" }), true);
  assert.equal(b.isBlocked({ artist: "the beatles", title: "Abbey Road" }), true);
  assert.equal(b.isBlocked({ artist: "The Rolling Stones", title: "Help!" }), false);
});

test("an album block matches the release under any uri, not the artist's other albums", () => {
  const db = store();
  block(db, { kind: "album", artist: "Ozzy Osbourne", title: "No More Tears", uri: "qobuz://album/1" });
  const b = blockList(db);
  assert.equal(b.isBlocked({ artist: "Ozzy Osbourne", title: "No More Tears" }), true, "a remaster is the same record");
  assert.equal(b.isBlocked({ artist: "Ozzy Osbourne", title: "Blizzard of Ozz" }), false);
});

test("a name that folds to nothing does not block every other such name", () => {
  const db = store();
  block(db, { kind: "artist", artist: "ジャンル" });
  const b = blockList(db);
  assert.equal(b.isBlocked({ artist: "ジャンル", title: "x" }), true);
  assert.equal(b.isBlocked({ artist: "別の", title: "x" }), false);
  assert.notEqual(artistKey("ジャンル"), "");
});

test("blocking is idempotent and an unblock is the parent's undo", () => {
  const db = store();
  const one = block(db, { kind: "artist", artist: "Artist 1" });
  block(db, { kind: "artist", artist: "artist 1" });
  assert.equal(blocks(db).length, 1);
  assert.equal(unblock(db, "artist", one.key), true);
  assert.equal(blocks(db).length, 0);
  assert.equal(unblock(db, "artist", one.key), false, "nothing left to undo");
});

test("a block needs an artist, and an album block needs a title", () => {
  const db = store();
  assert.throws(() => block(db, { kind: "artist", artist: "  " }));
  assert.throws(() => block(db, { kind: "album", artist: "A" }));
});

test("pin refuses a blocked album", () => {
  const db = store();
  upsertAlbum(db, album(1, { explicit: false }));
  block(db, { kind: "artist", artist: "Artist 1" });
  const out = pin(db, SIS, album(1).uri);
  assert.equal(out.ok, false);
  assert.equal(crate(db, SIS).length, 0);
});
