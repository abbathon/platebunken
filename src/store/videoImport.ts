/**
 * The parent's YouTube imports for his music videos (schema v12, `video_import`).
 *
 * One row per YouTube id: a link pasted twice is the same row, never a second download. The worker
 * (server/videoImport.ts) takes the oldest `venter` row, one at a time, and walks it through the
 * states /admin shows. A row left in `henter` or `konverterer` by a restart is put back to `venter`
 * at boot (`resumeInterrupted`), so nothing is stuck half-way forever.
 */
import type { DatabaseSync } from "node:sqlite";
import { setSettings as setSettingsSkip, settings as settingsSkip } from "./crate.ts";

export const IMPORT_STATES = ["venter", "henter", "konverterer", "i_jellyfin", "til_godkjenning", "på_lista", "feilet"] as const;
export type ImportState = typeof IMPORT_STATES[number];

export interface VideoImport {
  id: number;
  url: string;
  youtubeId: string;
  title: string | null;
  channel: string | null;
  durationS: number | null;
  thumbnail: string | null;
  state: ImportState;
  error: string | null;
  filePath: string | null;
  jellyfinId: string | null;
  createdAt: string;
  updatedAt: string;
}

const now = () => new Date().toISOString();

function row(r: Record<string, unknown>): VideoImport {
  return {
    id: Number(r.id), url: String(r.url), youtubeId: String(r.youtube_id),
    title: (r.title as string | null) ?? null, channel: (r.channel as string | null) ?? null,
    durationS: r.duration_s === null || r.duration_s === undefined ? null : Number(r.duration_s),
    thumbnail: (r.thumbnail as string | null) ?? null, state: r.state as ImportState,
    error: (r.error as string | null) ?? null, filePath: (r.file_path as string | null) ?? null,
    jellyfinId: (r.jellyfin_id as string | null) ?? null, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

export interface NewImport { youtubeId: string; url: string; title?: string | null; channel?: string | null; durationS?: number | null }

/**
 * Queue videos. A YouTube id already here is not queued again: it comes back under `existing`
 * with the state it is in, so /admin can say "finnes fra før".
 */
export function enqueue(db: DatabaseSync, items: readonly NewImport[]): { added: VideoImport[]; existing: VideoImport[] } {
  const added: VideoImport[] = [], existing: VideoImport[] = [];
  const ins = db.prepare(`INSERT INTO video_import (url, youtube_id, title, channel, duration_s, state, created_at, updated_at)
                          VALUES (?, ?, ?, ?, ?, 'venter', ?, ?) ON CONFLICT(youtube_id) DO NOTHING`);
  db.exec("BEGIN");
  try {
    for (const it of items) {
      const t = now();
      const r = ins.run(it.url, it.youtubeId, it.title ?? null, it.channel ?? null, it.durationS ?? null, t, t);
      const got = byYoutubeId(db, it.youtubeId)!;
      (Number(r.changes) > 0 ? added : existing).push(got);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { added, existing };
}

export const byYoutubeId = (db: DatabaseSync, ytid: string): VideoImport | null => {
  const r = db.prepare(`SELECT * FROM video_import WHERE youtube_id = ?`).get(ytid) as Record<string, unknown> | undefined;
  return r ? row(r) : null;
};

export const importById = (db: DatabaseSync, id: number): VideoImport | null => {
  const r = db.prepare(`SELECT * FROM video_import WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  return r ? row(r) : null;
};

export const byJellyfinId = (db: DatabaseSync, jfId: string): VideoImport | null => {
  const r = db.prepare(`SELECT * FROM video_import WHERE jellyfin_id = ?`).get(jfId) as Record<string, unknown> | undefined;
  return r ? row(r) : null;
};

/**
 * /admin's queue, newest first: every import that is not on the list yet, and the last `limit` that
 * are. Only the finished ones are a window: a video that waits for a parent must not fall out of it.
 */
export function imports(db: DatabaseSync, limit = 200): VideoImport[] {
  return (db.prepare(`SELECT * FROM video_import
      WHERE state <> 'på_lista' OR id IN (SELECT id FROM video_import WHERE state = 'på_lista' ORDER BY id DESC LIMIT ?)
      ORDER BY id DESC`).all(limit) as Record<string, unknown>[]).map(row);
}

/** The next job: the oldest waiting row. */
export function nextWaiting(db: DatabaseSync): VideoImport | null {
  const r = db.prepare(`SELECT * FROM video_import WHERE state = 'venter' ORDER BY id LIMIT 1`).get() as Record<string, unknown> | undefined;
  return r ? row(r) : null;
}

export type ImportPatch = Partial<Pick<VideoImport, "state" | "error" | "title" | "channel" | "durationS" | "thumbnail" | "filePath" | "jellyfinId">>;

const COLUMN: Record<keyof ImportPatch, string> = {
  state: "state", error: "error", title: "title", channel: "channel", durationS: "duration_s",
  thumbnail: "thumbnail", filePath: "file_path", jellyfinId: "jellyfin_id",
};

export function updateImport(db: DatabaseSync, id: number, patch: ImportPatch): void {
  const keys = (Object.keys(patch) as (keyof ImportPatch)[]).filter((k) => patch[k] !== undefined);
  if (!keys.length) return;
  const sets = keys.map((k) => `${COLUMN[k]} = ?`).join(", ");
  db.prepare(`UPDATE video_import SET ${sets}, updated_at = ? WHERE id = ?`)
    .run(...keys.map((k) => patch[k] as string | number | null), now(), id);
}

/** "Prøv igjen": a failed row waits again. Only a failed one. */
export function retryImport(db: DatabaseSync, id: number): boolean {
  const r = db.prepare(`UPDATE video_import SET state = 'venter', error = NULL, updated_at = ? WHERE id = ? AND state = 'feilet'`).run(now(), id);
  return Number(r.changes) > 0;
}

/** A restart in the middle of a job: back to the queue. Returns how many. */
export function resumeInterrupted(db: DatabaseSync): number {
  const r = db.prepare(`UPDATE video_import SET state = 'venter', updated_at = ? WHERE state IN ('henter', 'konverterer')`).run(now());
  return Number(r.changes);
}

/** The file was deleted: the row goes, so the same video can be imported again later. */
export function forgetImport(db: DatabaseSync, id: number): void {
  db.prepare(`DELETE FROM video_import WHERE id = ?`).run(id);
}

/* ── videos not to fetch again ──────────────────────────────────────── */

/**
 * YouTube ids the parent turned down ("Avvis", "Slett fila", "Ikke denne"). A followed playlist and
 * the suggestions leave them out, so a video does not come back at the next hourly check just
 * because it is still on the YouTube playlist. A link the parent pastes by hand takes it off again.
 * Kept in the setting `videoSkip`, the last 1000.
 */
const SKIP_KEY = "videoSkip";

export function skippedIds(db: DatabaseSync): Set<string> {
  const v = settingsSkip(db)[SKIP_KEY];
  return new Set(Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === "string") : []);
}

export function skipId(db: DatabaseSync, youtubeId: string): void {
  const s = skippedIds(db);
  s.delete(youtubeId);
  setSettingsSkip(db, { [SKIP_KEY]: [...s, youtubeId].slice(-1000) });
}

export function unskipIds(db: DatabaseSync, ids: readonly string[]): void {
  const s = skippedIds(db);
  if (!ids.some((id) => s.has(id))) return;
  for (const id of ids) s.delete(id);
  setSettingsSkip(db, { [SKIP_KEY]: [...s] });
}
