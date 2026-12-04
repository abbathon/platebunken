/**
 * Her own shelves: rows she names herself under her wall, "Dansemusikk", "Rolig"
 * (docs/plans/2026-11-29-studio-and-sibling.md §2, Veggen idea 4; schema v8).
 *
 * A shelf holds records that are on her wall. It is a way of sorting what she pinned, not a
 * second way to pin: `placeOnShelf` refuses a record that is not hanging there, and
 * `wallShelves` shows only what hangs there now and is not blocked, so nothing reaches a shelf
 * that her gate did not already let onto the wall.
 *
 * Only an open-gate profile has a wall to put shelves under. The store does not check that;
 * the routes do (server/herRoutes.ts), as for everything else that is hers.
 */
import type { DatabaseSync } from "node:sqlite";
import { blockList } from "./blocks.ts";

/** How many shelves she may have. A wall with a dozen rows under it is a second wall. */
export const MAX_WALL_SHELVES = 4;
/** A name fits on one line above its row. */
export const SHELF_NAME_MAX = 24;

export interface WallShelf {
  id: number;
  name: string;
  /** The records on it that hang on her wall now, in the wall's own order. */
  albums: string[];
}

/**
 * A name she typed, tidied, or null when it cannot be one. Letters and digits in any
 * alphabet, spaces, and a little punctuation; at least one letter or digit; at most
 * SHELF_NAME_MAX characters. No angle brackets, quotes or line breaks get in, and the page
 * escapes on the way out all the same.
 */
export function shelfName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/ +/g, " ").trim();
  if ([...name].length < 1 || [...name].length > SHELF_NAME_MAX) return null;
  if (!/^[\p{L}\p{N} .,!&'’-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) return null;
  return name;
}

export function wallShelves(db: DatabaseSync, profileId: string): WallShelf[] {
  const shelves = db.prepare(`SELECT id, name FROM wall_shelf WHERE profile_id = ? ORDER BY id`).all(profileId) as { id: number; name: string }[];
  if (!shelves.length) return [];
  // Joined to the wall: pinned, placed and not taken down. Alphabetical, like crateAlphabetical.
  const rows = db.prepare(
    `SELECT s.shelf_id AS shelf, a.uri, a.artist, a.title
       FROM wall_shelf_album s
       JOIN approved p ON p.profile_id = s.profile_id AND p.uri = s.uri
       JOIN album a ON a.uri = s.uri
      WHERE s.profile_id = ? AND p.position IS NOT NULL AND p.withdrawn_at IS NULL
      ORDER BY a.artist COLLATE NOCASE ASC, a.title COLLATE NOCASE ASC`,
  ).all(profileId) as { shelf: number; uri: string; artist: string; title: string }[];
  const blocks = blockList(db);
  return shelves.map((s) => ({
    id: Number(s.id), name: s.name,
    albums: rows.filter((r) => Number(r.shelf) === Number(s.id) && !blocks.isBlocked(r)).map((r) => r.uri),
  }));
}

export type CreateShelfResult = { ok: true; id: number } | { ok: false; error: "name" | "full" };

export function createWallShelf(db: DatabaseSync, profileId: string, rawName: unknown): CreateShelfResult {
  const name = shelfName(rawName);
  if (!name) return { ok: false, error: "name" };
  const have = db.prepare(`SELECT COUNT(*) AS n, COALESCE(MAX(id), 0) AS top FROM wall_shelf WHERE profile_id = ?`).get(profileId) as { n: number; top: number };
  if (Number(have.n) >= MAX_WALL_SHELVES) return { ok: false, error: "full" };
  const id = Number(have.top) + 1;
  db.prepare(`INSERT INTO wall_shelf (profile_id, id, name, created_at) VALUES (?, ?, ?, ?)`).run(profileId, id, name, new Date().toISOString());
  return { ok: true, id };
}

/** false for a name that cannot be one, or a shelf that is not this profile's. */
export function renameWallShelf(db: DatabaseSync, profileId: string, id: number, rawName: unknown): boolean {
  const name = shelfName(rawName);
  if (!name || !Number.isInteger(id)) return false;
  return Number(db.prepare(`UPDATE wall_shelf SET name = ? WHERE profile_id = ? AND id = ?`).run(name, profileId, id).changes) > 0;
}

/** Take a shelf away. Its records stay on her wall; they are only on no shelf. */
export function removeWallShelf(db: DatabaseSync, profileId: string, id: number): boolean {
  if (!Number.isInteger(id)) return false;
  return Number(db.prepare(`DELETE FROM wall_shelf WHERE profile_id = ? AND id = ?`).run(profileId, id).changes) > 0;
}

/**
 * Put a record from her wall on a shelf, move it from another, or (null) take it off its
 * shelf. false when the record does not hang on her wall or the shelf is not hers.
 */
export function placeOnShelf(db: DatabaseSync, profileId: string, uri: string, shelfId: number | null): boolean {
  const pinned = db.prepare(
    `SELECT 1 FROM approved WHERE profile_id = ? AND uri = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).get(profileId, uri);
  if (!pinned) return false;
  if (shelfId === null) {
    db.prepare(`DELETE FROM wall_shelf_album WHERE profile_id = ? AND uri = ?`).run(profileId, uri);
    return true;
  }
  if (!Number.isInteger(shelfId) || !db.prepare(`SELECT 1 FROM wall_shelf WHERE profile_id = ? AND id = ?`).get(profileId, shelfId)) return false;
  db.prepare(
    `INSERT INTO wall_shelf_album (profile_id, shelf_id, uri, placed_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(profile_id, uri) DO UPDATE SET shelf_id = excluded.shelf_id, placed_at = excluded.placed_at`,
  ).run(profileId, shelfId, uri, new Date().toISOString());
  return true;
}
