/**
 * Opening the store. Zero dependencies: `node:sqlite` is built in from Node 22.5 and this
 * project already runs on 26. A kiosk that must survive a decade should not carry a native
 * addon it has to rebuild on every Node upgrade.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { MIGRATIONS } from "./schema.ts";

export const DEFAULT_DB_PATH = "./data/platebunken.sqlite";

/**
 * Open the store and bring it up to the current schema. Safe to call repeatedly.
 *
 * Pass ":memory:" for tests. WAL is on because the curation worker writes while the kiosk
 * reads, and the child must never wait on a lock to see his covers.
 */
export function openStore(path = process.env.DATABASE_PATH ?? DEFAULT_DB_PATH): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  // The `pb` CLI is a second process on the same file. Without a busy timeout it fails at
  // once with "database is locked" whenever it meets one of the server's writes.
  const db = new DatabaseSync(path, { timeout: 5000 });
  try {
    db.exec("PRAGMA foreign_keys = ON");
    if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
    migrate(db);
    return db;
  } catch (e) {
    db.close(); // or its locks stand in the way of the next try
    throw e;
  }
}

export interface Opened {
  db: DatabaseSync;
  /** Null when all is well. Else what is wrong, for the log. */
  trouble: string | null;
  /** Nothing can be written before the process is started again. */
  readOnly: boolean;
}

/**
 * The store for the server, which must start also when the disk is full (review B2, 2026-12-27): two
 * children have their music through it, and all of that is there to be read.
 *
 * Reading a store in WAL mode takes two files beside it, `-wal` and `-shm`, and they go away at a
 * clean stop. On a full disk they cannot be made again, so the server ended at every start. Then:
 *
 *   1. As the only process (`locking_mode = EXCLUSIVE`): no `-shm` is needed, and an empty `-wal`
 *      takes no room on most disks. Writes fail for now and work again as soon as there is room.
 *      The `pb` CLI finds the store locked meanwhile.
 *   2. The file alone, read-only (`immutable`). Only when there is no `-wal` with something in it: that
 *      would be left out without a word.
 *
 * A new version's migration that has no room waits as well (`migrate` again, index.ts): the store as
 * it was is worth more than none. Anything else that is wrong with the file still throws.
 */
export function openAnyhow(path: string): Opened {
  try {
    return { db: openStore(path), trouble: null, readOnly: false };
  } catch (e) {
    if (path === ":memory:" || !existsSync(path) || !cannotWrite(e)) throw e;
    const why = (e as Error).message;
    const alone = tryOpen(() => new DatabaseSync(path, { timeout: 5000 }), (db) => {
      db.exec("PRAGMA locking_mode = EXCLUSIVE");
      db.exec("PRAGMA journal_mode = WAL");
    });
    if (alone) {
      const behind = tryMigrate(alone);
      return { db: alone, readOnly: false, trouble: `the store cannot be written (${why}); it is read as it is${behind}, and written again when there is room` };
    }
    const wal = `${path}-wal`;
    if (existsSync(wal) && statSync(wal).size > 0) throw e;
    const url = pathToFileURL(resolve(path));
    url.searchParams.set("immutable", "1");
    const still = tryOpen(() => new DatabaseSync(url, { readOnly: true }), () => {});
    if (!still) throw e;
    return { db: still, readOnly: true, trouble: `the store cannot be written (${why}); it is read as it is, and nothing is saved` };
  }
}

/** Opened, set up and read from, or null: SQLite says what is wrong at the first read, not at the opening. */
function tryOpen(open: () => DatabaseSync, setUp: (db: DatabaseSync) => void): DatabaseSync | null {
  let db: DatabaseSync | null = null;
  try {
    db = open();
    db.exec("PRAGMA foreign_keys = ON");
    setUp(db);
    db.prepare("SELECT COUNT(*) FROM sqlite_master").get();
    return db;
  } catch {
    db?.close();
    return null;
  }
}

function tryMigrate(db: DatabaseSync): string {
  try { migrate(db); return ""; } catch (e) {
    if (!cannotWrite(e)) throw e;
    return ", without the newest changes to it";
  }
}

/** No room, or a disk that takes no writes; not a broken file. SQLite's primary result codes. */
const READONLY = 8, IOERR = 10, FULL = 13, CANTOPEN = 14;
function cannotWrite(e: unknown): boolean {
  const { errcode, cause } = e as { errcode?: number; cause?: unknown };
  if (typeof errcode === "number") return [READONLY, IOERR, FULL, CANTOPEN].includes(errcode & 0xff);
  return cause !== undefined && cannotWrite(cause);
}

/**
 * Copy the whole store to `path`, consistently, while it is open and being written to.
 *
 * **Never `cp` a live database.** This one runs in WAL mode, so a plain file copy takes the
 * main file and leaves whatever has not been checkpointed yet in the `-wal` sidecar beside
 * it. It does not error and the result opens fine — it is just an older database than the one
 * you copied. A copy taken this way during deployment read 16 albums and 0 pending when the
 * real store had 46 and 30, and nothing anywhere said so.
 *
 * `VACUUM INTO` is SQLite's own answer: one transaction-consistent, already-compacted file,
 * safe to take from a running process. It applies to every backup of this product forever.
 *
 * The path is a bound parameter rather than interpolated SQL. That is not only injection
 * hygiene: the quoting needed to inline a path into `VACUUM INTO '...'` is exactly what made
 * the runbook's version of this an unreadable one-liner nobody could check.
 *
 * Refuses an existing target — a backup that silently overwrote yesterday's would be a backup
 * schedule that keeps exactly one copy. The check is ours rather than SQLite's because
 * SQLite's depends on what the file happens to contain: an old backup gives "output file
 * already exists", but any other file gives "file is not a database", which reads like the
 * SOURCE is corrupt and sends an operator to check the crate at the worst possible moment.
 */
export function backupTo(db: DatabaseSync, path: string): void {
  if (existsSync(path)) {
    throw new Error(`${path} already exists; back up to a new file rather than over an old one.`);
  }
  mkdirSync(dirname(path), { recursive: true });
  // Written under a temporary name and renamed only once it checks out. A run killed halfway
  // or out of disk would otherwise leave a file that opens as a valid EMPTY database under
  // the final name: counted as that day's backup, never retried, and kept by retention.
  const partial = `${path}${PARTIAL}${process.pid}`;
  rmSync(partial, { force: true });
  try {
    const before = rowCount(db, "approved");
    db.prepare("VACUUM INTO ?").run(partial);
    verifyCopy(partial, before);
    renameSync(partial, path);
  } catch (e) {
    rmSync(partial, { force: true });
    throw e;
  }
}

/** Marks a backup still being written. Never a name a backup is counted under. */
export const PARTIAL = ".partial-";

/**
 * Whether the copy is a whole store: SQLite finds it sound, the crate table is there, and
 * it is not empty when the store was not. Opened read-only so checking cannot change it.
 */
function verifyCopy(path: string, approvedRows: number | null): void {
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    const check = (copy.prepare("PRAGMA quick_check").get() as { quick_check: string }).quick_check;
    if (check !== "ok") throw new Error(`backup copy failed its check: ${check}`);
    const rows = rowCount(copy, "approved");
    if (rows === null) throw new Error("backup copy has no crate table");
    if (approvedRows && rows === 0) throw new Error("backup copy has an empty crate");
  } finally {
    copy.close();
  }
}

/** Rows in a table, or null when the table does not exist. */
function rowCount(db: DatabaseSync, table: string): number | null {
  const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
  if (!exists) return null;
  // The name is a constant from this file, not input.
  return Number((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n);
}

/** Apply any migrations the file has not seen, in order, each in its own transaction. */
export function migrate(db: DatabaseSync): number {
  const at = () => Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
  const from = at();
  for (let v = from; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]!);
      // user_version takes no bound parameter, and v is a loop index, not input.
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      // On a full disk SQLite has rolled back by itself, and says so with an error of its own.
      try { db.exec("ROLLBACK"); } catch { /* nothing left to undo */ }
      throw new Error(`Migration ${v + 1} failed: ${(e as Error).message}`, { cause: e });
    }
  }
  return at() - from;
}
