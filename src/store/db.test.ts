/**
 * Opening and copying the store.
 *
 *   node --test src/store/
 *
 * The backup tests exist because the failure they describe is silent. A `cp` of a live WAL
 * database produces a file that opens, passes an integrity check and is simply out of date —
 * there is no error to notice and no moment at which anyone finds out except the one where
 * the crate is being restored.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { backupTo, migrate, openAnyhow, openStore } from "./db.ts";
import { MIGRATIONS } from "./schema.ts";
import { approve, counts, ensureProfile, release, setTracks, suggest, upsertAlbum, type AlbumInput } from "./crate.ts";

const KID = "child_a";

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "platebunken-db-"));
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const album = (n: number): AlbumInput => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 1990 + n, coverProxyId: `cover-${n}`,
});

/** A store on disk, in WAL, with albums in the crate and candidates still pending. */
function live(dir: string) {
  const path = join(dir, "platebunken.sqlite");
  const db = openStore(path);
  ensureProfile(db, KID, "child A");
  for (let n = 1; n <= 5; n++) {
    const a = album(n);
    upsertAlbum(db, a);
    // A number line, or `release()` below places nothing: a crate position is permanent and
    // is never spent on an album that would open onto an empty track list.
    setTracks(db, a.uri, [{ n: 1, title: `Track 1 of ${n}` }]);
    suggest(db, a.uri, "seed", "test");
    approve(db, KID, a.uri);
  }
  release(db, KID, 3);
  for (let n = 6; n <= 8; n++) {
    const a = album(n);
    upsertAlbum(db, a);
    suggest(db, a.uri, "similar", "test");
  }
  return { db, path };
}

test("a backup taken from a live store sees everything the live store sees", () => {
  const dir = scratch();
  const { db } = live(dir);
  const before = counts(db, KID);
  assert.ok(before.inCrate > 0 && before.pending > 0, "the fixture has to have unflushed writes to be a test");

  const out = join(dir, "backup.sqlite");
  backupTo(db, out);

  // Opened read-only and WITHOUT migrating, so this asserts about the copied bytes rather
  // than about anything openStore might repair on the way in.
  const copy = new DatabaseSync(out, { readOnly: true });
  const inCrate = Number((copy.prepare(
    `SELECT COUNT(*) AS n FROM approved WHERE profile_id = ? AND position IS NOT NULL`,
  ).get(KID) as { n: number }).n);
  const pending = Number((copy.prepare(
    `SELECT COUNT(*) AS n FROM candidate WHERE decided_at IS NULL`,
  ).get() as { n: number }).n);

  assert.equal(inCrate, before.inCrate);
  assert.equal(pending, before.pending);
  copy.close();
  db.close();
});

test("a backup is a complete database, not a fragment needing its -wal sidecar", () => {
  const dir = scratch();
  const { db } = live(dir);
  const out = join(dir, "backup.sqlite");
  backupTo(db, out);
  db.close();

  const copy = new DatabaseSync(out, { readOnly: true });
  const check = (copy.prepare("PRAGMA integrity_check").get() as { integrity_check: string });
  assert.equal(check.integrity_check, "ok");
  // The schema version travels with it: a restored crate must not be re-migrated from zero.
  assert.ok(Number((copy.prepare("PRAGMA user_version").get() as { user_version: number }).user_version) > 0);
  copy.close();
});

test("backing up over an existing file is refused, and says so in words", () => {
  const dir = scratch();
  const { db } = live(dir);
  const out = join(dir, "backup.sqlite");
  writeFileSync(out, "yesterday's backup");

  // Overwriting silently would turn a backup schedule into a single rolling copy.
  assert.throws(() => backupTo(db, out), /already exists/);
  db.close();
});

test("a backup into a directory that does not exist yet creates it", () => {
  const dir = scratch();
  const { db } = live(dir);
  const out = join(dir, "nested", "deeper", "backup.sqlite");

  backupTo(db, out);

  const copy = new DatabaseSync(out, { readOnly: true });
  assert.equal((copy.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check, "ok");
  copy.close();
  db.close();
});

test("a copy that does not hold the crate never gets the backup's name", () => {
  const dir = scratch();
  // A database with no crate table: what an emptied or broken copy looks like after VACUUM.
  const empty = new DatabaseSync(":memory:");
  const out = join(dir, "backup.sqlite");

  assert.throws(() => backupTo(empty, out), /no crate table/);
  // Neither under the final name, where it would count as the day's backup, nor as a leftover.
  assert.deepEqual(readdirSync(dir), []);
  empty.close();
});

test("the store waits for another process's write rather than failing at once", () => {
  const dir = scratch();
  const path = join(dir, "platebunken.sqlite");
  const db = openStore(path);
  // The pragma reports the busy timeout the connection was opened with.
  assert.equal(Number((db.prepare("PRAGMA busy_timeout").get() as { timeout: number }).timeout), 5000);
  db.close();
  // In-memory stores, which every test uses, still open.
  openStore(":memory:").close();
});

/* ── a start on a full disk (review B2, 2026-12-27) ─────────────────── */

/**
 * SQLite needs two files beside the store and cannot make them on a full disk. Here something stands
 * in their place instead, which fails in the same way on any system and for any user. A real full
 * disk, on Linux and on a Mac, was tried by hand.
 */
const noShm = (path: string) => symlinkSync("/no/such/folder/shm", `${path}-shm`);
const noWal = (path: string) => symlinkSync("/no/such/folder/wal", `${path}-wal`);

test("no room for the files beside the store: it opens as it is, and is written again when there is room", () => {
  const dir = scratch();
  const { db, path } = live(dir);
  const before = counts(db, KID);
  db.close();
  noShm(path);
  assert.throws(() => openStore(path));

  const o = openAnyhow(path);
  assert.match(o.trouble!, /cannot be written/);
  assert.equal(o.readOnly, false);
  assert.deepEqual(counts(o.db, KID), before);
  ensureProfile(o.db, "child_b", "child B");
  o.db.close();
  rmSync(`${path}-shm`, { force: true });
  const after = openAnyhow(path);
  assert.equal(after.trouble, null);
  assert.equal(after.db.prepare("SELECT COUNT(*) AS n FROM profile").get()!.n, 2);
  after.db.close();
});

test("not a single file can be made: the store is there to be read, and says that nothing is saved", () => {
  const dir = scratch();
  const { db, path } = live(dir);
  const before = counts(db, KID);
  db.close();
  noWal(path);
  const o = openAnyhow(path);
  assert.equal(o.readOnly, true);
  assert.match(o.trouble!, /nothing is saved/);
  assert.deepEqual(counts(o.db, KID), before);
  assert.throws(() => ensureProfile(o.db, "child_b", "child B"), /readonly/);
  o.db.close();
});

test("a new version's migration that has no room waits, and is made when there is", () => {
  const dir = scratch(), path = join(dir, "old.sqlite");
  const old = new DatabaseSync(path);
  old.exec("PRAGMA journal_mode = WAL");
  for (const m of MIGRATIONS.slice(0, -1)) old.exec(m);
  old.exec(`PRAGMA user_version = ${MIGRATIONS.length - 1}`);
  ensureProfile(old, KID, "child A");
  old.close();
  noWal(path);
  const o = openAnyhow(path);
  assert.equal(o.db.prepare("SELECT COUNT(*) AS n FROM profile").get()!.n, 1);
  assert.throws(() => migrate(o.db), /Migration/);
  o.db.close();
  rmSync(`${path}-wal`);
  assert.equal(migrate(openAnyhow(path).db), 0, "and the next start has made it");
});

test("a file that is broken, or not there, is not opened anyhow", () => {
  const dir = scratch();
  const broken = join(dir, "broken.sqlite");
  writeFileSync(broken, "this is not a store, and never was one. ".repeat(200));
  assert.throws(() => openAnyhow(broken));
  // Changes that were not yet moved into the file would be left out, and nobody told.
  const { db, path } = live(join(dir));
  db.close();
  mkdirSync(`${path}-wal`);
  writeFileSync(join(`${path}-wal`, "x"), "x");
  assert.throws(() => openAnyhow(path));
});
