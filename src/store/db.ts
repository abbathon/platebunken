/**
 * Opening the store. Zero dependencies: `node:sqlite` is built in from Node 22.5 and this
 * project already runs on 26. A kiosk that must survive a decade should not carry a native
 * addon it has to rebuild on every Node upgrade.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname } from "node:path";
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
  db.exec("PRAGMA foreign_keys = ON");
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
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
      db.exec("ROLLBACK");
      throw new Error(`Migration ${v + 1} failed: ${(e as Error).message}`, { cause: e });
    }
  }
  return at() - from;
}
