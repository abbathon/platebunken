/**
 * Where a record on her wall was found ("Funnet 4. desember i Bubblegum Pop"), and when.
 *
 * No table of its own: one profile_setting row, `wall.found`, a JSON map from album uri to
 * `{ at, from }`. No route writes it but `/api/pin` (app.ts), and the settings routes cannot
 * reach it (settings.ts writes only its DEFAULTS keys). It is pruned to what hangs on her wall
 * whenever it is written, and when she takes a record down (herRoutes.ts `/api/unpin`), and it
 * never holds more than FOUND_MAX records, the oldest going first.
 *
 * When there is no entry (a record pinned before 0.9.22), the pin's own `approved_at` still
 * says when, and the page says "På veggen din fra før".
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export const FOUND_KEY = "wall.found";
/** More than a wall holds in practice; the oldest go first. */
export const FOUND_MAX = 400;
/** A crate's name as the page sends it: a playlist row's name fits easily. */
export const FROM_MAX = 40;
/** What the page sends for a record found in her search. */
export const FROM_SEARCH = "søk";

export interface Found { at: string; from: string | null }

/**
 * A `from` label from a request: undefined/null/"" is no label (null); a string of at most
 * FROM_MAX characters with no control characters is kept, trimmed; anything else is invalid
 * (the route answers 400 and pins nothing).
 */
export function fromLabel(v: unknown): { ok: true; from: string | null } | { ok: false } {
  if (v === undefined || v === null) return { ok: true, from: null };
  if (typeof v !== "string") return { ok: false };
  const t = v.trim();
  if (!t) return { ok: true, from: null };
  // eslint-disable-next-line no-control-regex
  if ([...t].length > FROM_MAX || /[\u0000-\u001f\u007f]/.test(t)) return { ok: false };
  return { ok: true, from: t };
}

function onWall(db: DatabaseSync, profileId: string): Set<string> {
  return new Set((db.prepare(
    `SELECT uri FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).all(profileId) as { uri: string }[]).map((r) => r.uri));
}

function read(db: DatabaseSync, profileId: string): Record<string, Found> {
  const raw = profileSettings(db, profileId)[FOUND_KEY];
  const out: Record<string, Found> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [uri, v] of Object.entries(raw as Record<string, unknown>)) {
    const f = v as { at?: unknown; from?: unknown } | null;
    if (!f || typeof f.at !== "string" || !Number.isFinite(Date.parse(f.at))) continue;
    out[uri] = { at: f.at, from: typeof f.from === "string" && f.from ? f.from.slice(0, FROM_MAX) : null };
  }
  return out;
}

function write(db: DatabaseSync, profileId: string, all: Record<string, Found>): void {
  const wall = onWall(db, profileId);
  const kept = Object.entries(all).filter(([uri]) => wall.has(uri))
    .sort((a, b) => a[1].at.localeCompare(b[1].at))
    .slice(-FOUND_MAX);
  setProfileSettings(db, profileId, { [FOUND_KEY]: Object.fromEntries(kept) });
}

/** A record just pinned: where it was found, and now. Call after the pin succeeded. */
export function recordFound(db: DatabaseSync, profileId: string, uri: string, from: string | null, at = new Date()): void {
  write(db, profileId, { ...read(db, profileId), [uri]: { at: at.toISOString(), from } });
}

/** A record taken down: its story goes with it. Hanging it up again starts a new one. */
export function forgetFound(db: DatabaseSync, profileId: string, uri: string): void {
  const all = read(db, profileId);
  if (!(uri in all)) return;
  delete all[uri];
  write(db, profileId, all);
}

/**
 * Every record on her wall: when it was pinned (the story's time, else the pin's own
 * `approved_at`), where it was found (null: no label), and whether there is a story at all.
 */
export function foundOnWall(db: DatabaseSync, profileId: string): Record<string, Found & { known: boolean }> {
  const story = read(db, profileId);
  const rows = db.prepare(
    `SELECT uri, approved_at FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).all(profileId) as { uri: string; approved_at: string }[];
  const out: Record<string, Found & { known: boolean }> = {};
  for (const r of rows) {
    const s = story[r.uri];
    out[r.uri] = s ? { ...s, known: true } : { at: r.approved_at, from: null, known: false };
  }
  return out;
}
