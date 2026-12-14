/**
 * The parent's choices for his music videos, and his watch log (schema v12: `video_choice`,
 * `video_watch`). By Jellyfin item id, so a video placed in the folder by hand has them too.
 *
 *   record_uri  NULL: the record the server matches by artist (videoRecords.ts); '': none; else
 *               an album uri from his crate.
 *   picture     NULL: the video's own thumbnail; else one of its frames (videoAssets.ts).
 *   first_seen  set the first time a sync finds it on his list: "Nytt!" counts from here.
 */
import type { DatabaseSync } from "node:sqlite";

export interface VideoChoice {
  jellyfinId: string;
  recordUri: string | null;
  picture: number | null;
  firstSeen: string | null;
}

const now = () => new Date().toISOString();

export function choices(db: DatabaseSync): Map<string, VideoChoice> {
  const rows = db.prepare(`SELECT jellyfin_id, record_uri, picture, first_seen FROM video_choice`).all() as Record<string, unknown>[];
  return new Map(rows.map((r) => [String(r.jellyfin_id), {
    jellyfinId: String(r.jellyfin_id),
    recordUri: (r.record_uri as string | null) ?? null,
    picture: r.picture === null || r.picture === undefined ? null : Number(r.picture),
    firstSeen: (r.first_seen as string | null) ?? null,
  }]));
}

export const choiceOf = (db: DatabaseSync, jfId: string): VideoChoice =>
  choices(db).get(jfId) ?? { jellyfinId: jfId, recordUri: null, picture: null, firstSeen: null };

/** Set the record and/or the picture. `undefined` leaves a field as it is. */
export function setChoice(db: DatabaseSync, jfId: string, patch: { recordUri?: string | null; picture?: number | null }): void {
  const cur = choiceOf(db, jfId);
  const recordUri = patch.recordUri === undefined ? cur.recordUri : patch.recordUri;
  const picture = patch.picture === undefined ? cur.picture : patch.picture;
  db.prepare(`INSERT INTO video_choice (jellyfin_id, record_uri, picture, first_seen, updated_at) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(jellyfin_id) DO UPDATE SET record_uri = excluded.record_uri, picture = excluded.picture, updated_at = excluded.updated_at`)
    .run(jfId, recordUri, picture, cur.firstSeen, now());
}

/** A sync found these on his list: the ones never seen before get today as their first day. */
export function markSeen(db: DatabaseSync, jfIds: readonly string[], at = now()): void {
  const ins = db.prepare(`INSERT INTO video_choice (jellyfin_id, first_seen, updated_at) VALUES (?, ?, ?)
                          ON CONFLICT(jellyfin_id) DO UPDATE SET first_seen = COALESCE(video_choice.first_seen, excluded.first_seen)`);
  db.exec("BEGIN");
  try { for (const id of jfIds) ins.run(id, at, at); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
}

/** The video's file is gone: its choices go with it. The watch log stays, as the play log does. */
export function forgetChoice(db: DatabaseSync, jfId: string): void {
  db.prepare(`DELETE FROM video_choice WHERE jellyfin_id = ?`).run(jfId);
}

export function recordWatch(db: DatabaseSync, profileId: string, jfId: string, at = now()): void {
  db.prepare(`INSERT INTO video_watch (profile_id, jellyfin_id, at) VALUES (?, ?, ?)`).run(profileId, jfId, at);
}

/** How many times he watched each video. */
export function watchCounts(db: DatabaseSync, profileId: string): Map<string, number> {
  const rows = db.prepare(`SELECT jellyfin_id, COUNT(*) AS n FROM video_watch WHERE profile_id = ? GROUP BY jellyfin_id`).all(profileId) as Record<string, unknown>[];
  return new Map(rows.map((r) => [String(r.jellyfin_id), Number(r.n)]));
}
