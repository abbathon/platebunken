/**
 * "Hva spilte jeg?": the older child's own play history on her wall (plan §7a).
 *
 * Read from `listen` (what the server saw her speaker actually play, store/stats.ts), not from
 * `play` (what was pressed): a record she started and let run is every song she heard, and
 * that is what she will remember. Her profile's rows only; listenRouter.ts already decides
 * whose listen is whose.
 *
 * What is left out:
 *   - under twenty seconds heard: skipped past, not played;
 *   - a record the store does not know (nothing to draw), and a record the parent has since
 *     blocked (the block list holds on the way out, as everywhere else);
 *   - the same song twice in a row, which is one line.
 */
import type { DatabaseSync } from "node:sqlite";
import { blockList } from "./blocks.ts";

export interface HistoryItem {
  album: string;
  artist: string;
  albumTitle: string;
  coverProxyId: string | null;
  /** The track number, or null when MA did not say; then `title` is the record's. */
  n: number | null;
  title: string;
  /** The track's own uri, when known, so the page can start exactly that song again. */
  uri: string | null;
  /** When it started, ISO. */
  at: string;
}

const HEARD_SEC = 20;

export function listenHistory(db: DatabaseSync, profileId: string, limit = 40): HistoryItem[] {
  const rows = db.prepare(
    `SELECT l.album_uri AS album, a.artist, a.title AS albumTitle, a.cover_proxy_id AS coverProxyId,
            l.track_n AS n, t.title AS trackTitle, t.uri AS trackUri, l.started_at AS at
       FROM listen l
       JOIN album a ON a.uri = l.album_uri
       LEFT JOIN track t ON t.album_uri = l.album_uri AND t.n = l.track_n
      WHERE l.profile_id = ? AND l.heard_sec >= ?
      ORDER BY l.started_at DESC
      LIMIT ?`,
  ).all(profileId, HEARD_SEC, limit * 4) as unknown as {
    album: string; artist: string; albumTitle: string; coverProxyId: string | null;
    n: number | null; trackTitle: string | null; trackUri: string | null; at: string;
  }[];

  const blocked = blockList(db);
  const out: HistoryItem[] = [];
  for (const r of rows) {
    if (out.length >= limit) break;
    if (blocked.isBlocked({ artist: r.artist, title: r.albumTitle })) continue;
    const last = out[out.length - 1];
    if (last && last.album === r.album && last.n === r.n) continue;
    out.push({
      album: r.album, artist: r.artist, albumTitle: r.albumTitle, coverProxyId: r.coverProxyId,
      n: r.trackTitle ? r.n : null, title: r.trackTitle ?? r.albumTitle, uri: r.trackUri, at: r.at,
    });
  }
  return out;
}

/** A record she keeps coming back to that is not on her wall (0.9.43, "Spilt 4 dager"). */
export interface OftenPlayed { album: string; artist: string; albumTitle: string; coverProxyId: string | null; days: number }

/** On how many days a record counts as hers to keep: three, within the last month. */
export const OFTEN_DAYS = 3;
export const OFTEN_WINDOW_DAYS = 30;

/**
 * The records she played on at least OFTEN_DAYS different days in the last OFTEN_WINDOW_DAYS,
 * that are not on her wall, most days first (then the latest). A day, not a play: a record left
 * running is one day of it, not twelve songs. The block list holds, as everywhere.
 */
export function playedOften(db: DatabaseSync, profileId: string, now = new Date(), limit = 3): OftenPlayed[] {
  const since = new Date(now.getTime() - OFTEN_WINDOW_DAYS * 86_400_000).toISOString();
  const rows = db.prepare(
    `SELECT l.album_uri AS album, a.artist, a.title AS albumTitle, a.cover_proxy_id AS coverProxyId,
            COUNT(DISTINCT substr(l.started_at, 1, 10)) AS days, MAX(l.started_at) AS last
       FROM listen l
       JOIN album a ON a.uri = l.album_uri
      WHERE l.profile_id = ? AND l.heard_sec >= ? AND l.started_at >= ?
        AND NOT EXISTS (SELECT 1 FROM approved p WHERE p.profile_id = l.profile_id AND p.uri = l.album_uri
                          AND p.withdrawn_at IS NULL AND p.position IS NOT NULL)
      GROUP BY l.album_uri
     HAVING days >= ?
      ORDER BY days DESC, last DESC
      LIMIT ?`,
  ).all(profileId, HEARD_SEC, since, OFTEN_DAYS, limit * 3) as unknown as (OftenPlayed & { last: string })[];
  const blocked = blockList(db);
  return rows.filter((r) => !blocked.isBlocked({ artist: r.artist, title: r.albumTitle }))
    .slice(0, limit).map(({ last: _last, ...r }) => ({ ...r, days: Number(r.days) }));
}
