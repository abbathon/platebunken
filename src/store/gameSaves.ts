/**
 * Where a child is in a game from the games room (`game_save`): one place for each child and game,
 * packed by the play page (src/ui/src/games/save.ts) and never opened here, and a small picture of it.
 */
import type { DatabaseSync } from "node:sqlite";

/** Packed, with its picture. A Mega Drive's whole memory is about 1 MB, and 10 to 20 kB when it is packed. */
export const SAVE_MAX_BYTES = 4 * 1024 * 1024;
export const PICTURE_MAX_BYTES = 100 * 1024;

export interface GameSave { core: string; data: Uint8Array; savedAt: string }

export const isWebp = (b: Uint8Array): boolean =>
  b.length > 12 && Buffer.from(b.buffer, b.byteOffset, 12).toString("latin1").replace(/^RIFF....WEBP$/s, "ok") === "ok";

export function gameSave(db: DatabaseSync, profileId: string, gameId: number): GameSave | null {
  const r = db.prepare("SELECT core, data, saved_at AS savedAt FROM game_save WHERE profile_id = ? AND game_id = ?").get(profileId, gameId);
  return (r as GameSave | undefined) ?? null;
}

/** Every place this child has, by game: when, and whether there is a picture. */
export function gamePlaces(db: DatabaseSync, profileId: string): Map<number, { savedAt: string; picture: boolean }> {
  const rows = db.prepare("SELECT game_id AS id, saved_at AS savedAt, picture IS NOT NULL AS picture FROM game_save WHERE profile_id = ?").all(profileId) as { id: number; savedAt: string; picture: number }[];
  return new Map(rows.map((r) => [r.id, { savedAt: r.savedAt, picture: r.picture === 1 }]));
}

export function gamePicture(db: DatabaseSync, profileId: string, gameId: number): Uint8Array | null {
  const r = db.prepare("SELECT picture FROM game_save WHERE profile_id = ? AND game_id = ?").get(profileId, gameId) as { picture: Uint8Array | null } | undefined;
  return r?.picture ?? null;
}

export function keepGame(db: DatabaseSync, profileId: string, gameId: number, s: { core: string; data: Uint8Array; picture: Uint8Array | null }): void {
  db.prepare(`INSERT INTO game_save (profile_id, game_id, core, data, picture, saved_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (profile_id, game_id) DO UPDATE SET core = excluded.core, data = excluded.data, picture = excluded.picture, saved_at = excluded.saved_at`)
    .run(profileId, gameId, s.core, s.data, s.picture, new Date().toISOString());
}
