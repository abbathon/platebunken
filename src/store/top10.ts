/**
 * "Min topp 10": her own chart, up to ten records from her wall, 1 = her favourite.
 *
 * No table of its own: one profile_setting row, `wall.top10`, an ordered JSON list of album
 * uris. Only records that hang on her wall may be on it; one taken down leaves it (herRoutes.ts
 * `/api/unpin`), and anything no longer on her wall is dropped whenever it is read.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export const TOP_KEY = "wall.top10";
export const TOP_MAX = 10;

function onWall(db: DatabaseSync, profileId: string): Set<string> {
  return new Set((db.prepare(
    `SELECT uri FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).all(profileId) as { uri: string }[]).map((r) => r.uri));
}

/** Her list, places 1.., with anything no longer on her wall left out. */
export function top10(db: DatabaseSync, profileId: string): string[] {
  const raw = profileSettings(db, profileId)[TOP_KEY];
  if (!Array.isArray(raw)) return [];
  const wall = onWall(db, profileId);
  const out: string[] = [];
  for (const u of raw) if (typeof u === "string" && wall.has(u) && !out.includes(u)) out.push(u);
  return out.slice(0, TOP_MAX);
}

/**
 * Her list, as the page sends it whole. Refused (and nothing written) unless it is a list of
 * at most TOP_MAX distinct uris that all hang on her wall.
 */
export function setTop10(db: DatabaseSync, profileId: string, uris: unknown): { ok: true; uris: string[] } | { ok: false; error: string } {
  if (!Array.isArray(uris) || uris.length > TOP_MAX) return { ok: false, error: "a list of at most 10" };
  if (!uris.every((u) => typeof u === "string")) return { ok: false, error: "uris only" };
  if (new Set(uris).size !== uris.length) return { ok: false, error: "a record once" };
  const wall = onWall(db, profileId);
  if (!uris.every((u) => wall.has(u as string))) return { ok: false, error: "only records on her wall" };
  setProfileSettings(db, profileId, { [TOP_KEY]: uris });
  return { ok: true, uris: uris as string[] };
}

/** A record taken down leaves her list. */
export function dropFromTop10(db: DatabaseSync, profileId: string, uri: string): void {
  const raw = profileSettings(db, profileId)[TOP_KEY];
  if (!Array.isArray(raw) || !raw.includes(uri)) return;
  setProfileSettings(db, profileId, { [TOP_KEY]: raw.filter((u) => u !== uri) });
}
