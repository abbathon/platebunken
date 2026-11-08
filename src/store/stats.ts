/**
 * What he has been listening to, counted.
 *
 * Two readers. The parent gets the whole picture, at /admin and behind the settings gate on the
 * device. The child gets one small piece of it: the billboard, which replaced the most-played
 * shelf — his own top records and top tracks, as covers and bars. Everything here is read from
 * the play log and nothing is stored, so no number can drift from what actually happened.
 *
 * The log counts DELIBERATE choices only (schema v3): a track he pressed, not one that played
 * because the one before it ended. Every figure below inherits that, which makes them smaller
 * than a scrobbler's and more honest about what he actually reaches for.
 *
 * Days and hours are LOCAL time. The container sets TZ (compose.yml) for the trickle's morning,
 * and "today" and "at 19:00" have to mean the same thing to the parent reading them.
 */
import type { DatabaseSync } from "node:sqlite";
import { CHOICES } from "./crate.ts";

export interface RankedAlbum {
  uri: string;
  artist: string;
  title: string;
  coverProxyId: string | null;
  plays: number;
}

export interface RankedTrack {
  uri: string;
  artist: string;
  albumTitle: string;
  coverProxyId: string | null;
  n: number;
  title: string;
  plays: number;
}

export interface Discovery {
  uri: string;
  artist: string;
  title: string;
  coverProxyId: string | null;
  firstPlayed: string;
  /** How it reached the crate: seed, similar, chart or request. */
  source: string;
}

/** One listen as the server's queue tracker reported it. See schema v6. */
export interface ListenRow {
  albumUri: string | null;
  trackUri: string | null;
  trackNumber: number | null;
  startedAt: Date;
  heardSec: number;
  durationSec: number | null;
  completed: boolean;
  deliberate: boolean;
}

/**
 * Store a listen. Never throws: it is called from the speaker's event path, and a failed write
 * there must not be able to touch what he hears.
 */
export function recordListen(db: DatabaseSync, profileId: string, l: ListenRow): void {
  try {
    // Under a second is a skip on the way past, not a listen.
    if (!(l.heardSec >= 1)) return;
    db.prepare(
      `INSERT INTO listen (profile_id, album_uri, track_uri, track_n, started_at, heard_sec, duration_sec, completed, deliberate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      profileId, l.albumUri, l.trackUri,
      Number.isInteger(l.trackNumber) && (l.trackNumber as number) > 0 ? l.trackNumber : null,
      l.startedAt.toISOString(), Math.round(l.heardSec),
      l.durationSec ? Math.round(l.durationSec) : null,
      l.completed ? 1 : 0, l.deliberate ? 1 : 0,
    );
  } catch (e) {
    console.error(`[listen] not stored: ${(e as Error).message}`);
  }
}

export interface Listening {
  /** Seconds heard: today, last 7 and 30 days, and inside the stats window. */
  todaySec: number;
  weekSec: number;
  monthSec: number;
  windowSec: number;
  /** Inside the window: heard seconds of tracks he chose, and of tracks that played on. */
  chosenSec: number;
  autoSec: number;
  /** Inside the window: listens that ran to the end (or past the halfway mark), of all listens. */
  completed: number;
  listens: number;
  /** Seconds heard per local day, the same 30 days as `daily`. */
  dailySec: number[];
  /** When the first listen was stored, or null — the parent needs to know since when this counts. */
  since: string | null;
}

export interface Stats {
  /** The window the rankings and the discovery list cover, in days. 0 means all time. */
  days: number;
  plays: { today: number; week: number; month: number; all: number };
  /** One bucket per local day for the last 30 days, oldest first. Days with no plays are 0. */
  daily: { day: string; plays: number }[];
  /** Plays per local hour of the day, 0–23, over the window. */
  hours: number[];
  topAlbums: RankedAlbum[];
  topTracks: RankedTrack[];
  topArtists: { artist: string; plays: number }[];
  crate: {
    /** Albums on his grid right now. */
    size: number;
    /** Of those, how many he has ever played. */
    played: number;
    /** Tracks he has liked by hand. */
    likes: number;
  };
  /**
   * Records he played for the first time inside the window. `discovered` is the subset that
   * reached the crate through the curation worker (similar, chart) rather than from the parent
   * (seed, request) — PRODUCT.md's success measure, "monthly discovers something the parent
   * never showed them", as close as a play log can get to it.
   */
  firstPlays: Discovery[];
  discovered: number;
  listening: Listening;
}

/** Local calendar day, YYYY-MM-DD. */
export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Only albums still on his grid. A withdrawn record's plays stay in the log, not in a ranking. */
const IN_CRATE = `EXISTS (SELECT 1 FROM approved ap WHERE ap.profile_id = p.profile_id AND ap.uri = p.uri
                          AND ap.position IS NOT NULL AND ap.withdrawn_at IS NULL)`;

/**
 * Albums ranked by deliberate plays inside a window. A tie goes to the one played more recently,
 * then to the later row, so a ranking of equals does not reshuffle on every reload.
 */
export function topAlbums(db: DatabaseSync, profileId: string, sinceIso: string | null, limit: number): RankedAlbum[] {
  return (db.prepare(
    `SELECT p.uri, a.artist, a.title, a.cover_proxy_id AS cover, COUNT(*) AS plays,
            MAX(p.played_at) AS last, MAX(p.seq) AS seq
       FROM ${CHOICES} p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.played_at >= ? AND ${IN_CRATE}
      GROUP BY p.uri ORDER BY plays DESC, last DESC, seq DESC LIMIT ?`,
  ).all(profileId, sinceIso ?? "", limit) as Record<string, unknown>[]).map((r) => ({
    uri: r.uri as string,
    artist: r.artist as string,
    title: r.title as string,
    coverProxyId: (r.cover as string | null) ?? null,
    plays: Number(r.plays),
  }));
}

/** Tracks ranked the same way. Plays with an unknown track number are not a track. */
export function topTracks(db: DatabaseSync, profileId: string, sinceIso: string | null, limit: number): RankedTrack[] {
  return (db.prepare(
    `SELECT p.uri, p.track_n AS n, a.artist, a.title AS album_title, a.cover_proxy_id AS cover,
            t.title, COUNT(*) AS plays, MAX(p.played_at) AS last, MAX(p.seq) AS seq
       FROM ${CHOICES} p
       JOIN album a ON a.uri = p.uri
       JOIN track t ON t.album_uri = p.uri AND t.n = p.track_n
      WHERE p.profile_id = ? AND p.track_n IS NOT NULL AND p.played_at >= ? AND ${IN_CRATE}
      GROUP BY p.uri, p.track_n ORDER BY plays DESC, last DESC, seq DESC LIMIT ?`,
  ).all(profileId, sinceIso ?? "", limit) as Record<string, unknown>[]).map((r) => ({
    uri: r.uri as string,
    artist: r.artist as string,
    albumTitle: r.album_title as string,
    coverProxyId: (r.cover as string | null) ?? null,
    n: Number(r.n),
    title: r.title as string,
    plays: Number(r.plays),
  }));
}

export function stats(db: DatabaseSync, profileId: string, days = 30, at: Date = new Date(), limit = 10): Stats {
  const today = startOfLocalDay(at);
  // Calendar arithmetic, not milliseconds: a day that contains a DST change is 23 or 25 hours.
  const daysAgo = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - n);
  const since = days > 0 ? daysAgo(days - 1).toISOString() : null;
  const count = (fromIso: string) => Number((db.prepare(
    `SELECT COUNT(*) AS n FROM ${CHOICES} WHERE profile_id = ? AND played_at >= ?`,
  ).get(profileId, fromIso) as { n: number }).n);

  // The daily strip is always the last 30 days, whatever the ranking window: it is the shape
  // of the month, and a 7-day strip of seven bars says very little.
  const stripFrom = daysAgo(29);
  const daily = Array.from({ length: 30 }, (_, i) => ({ day: localDay(daysAgo(29 - i)), plays: 0 }));
  const dayIndex = new Map(daily.map((d, i) => [d.day, i]));
  const hours = new Array<number>(24).fill(0);
  // One pass over whichever reaches further back: the strip's month, or the ranking window.
  const stripIso = stripFrom.toISOString();
  const from = since === null ? "" : since < stripIso ? since : stripIso;
  const rows = db.prepare(`SELECT played_at FROM ${CHOICES} WHERE profile_id = ? AND played_at >= ?`)
    .all(profileId, from) as { played_at: string }[];
  for (const { played_at } of rows) {
    const d = new Date(played_at);
    const i = dayIndex.get(localDay(d));
    if (i !== undefined) daily[i]!.plays++;
    if (since === null || played_at >= since) hours[d.getHours()]!++;
  }

  const topArtists = (db.prepare(
    `SELECT a.artist, COUNT(*) AS plays, MAX(p.played_at) AS last
       FROM ${CHOICES} p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.played_at >= ? AND ${IN_CRATE}
      GROUP BY a.artist ORDER BY plays DESC, last DESC LIMIT ?`,
  ).all(profileId, since ?? "", limit) as Record<string, unknown>[])
    .map((r) => ({ artist: r.artist as string, plays: Number(r.plays) }));

  const one = (sql: string) => Number((db.prepare(sql).get(profileId) as { n: number }).n);
  const crate = {
    size: one(`SELECT COUNT(*) AS n FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL`),
    played: one(`SELECT COUNT(DISTINCT p.uri) AS n FROM play p WHERE p.profile_id = ? AND ${IN_CRATE}`),
    likes: one(`SELECT COUNT(*) AS n FROM manual_favourite WHERE profile_id = ?`),
  };

  /**
   * First plays inside the window. The source is the album's EARLIEST candidate row — how it
   * first reached the parent — because a record the parent seeded and the worker later also
   * suggested was still shown to him by the parent.
   */
  const firstPlays = (db.prepare(
    `SELECT f.uri, f.first, a.artist, a.title, a.cover_proxy_id AS cover,
            (SELECT c.source FROM candidate c WHERE c.uri = f.uri ORDER BY c.suggested_at, c.rowid LIMIT 1) AS source
       FROM (SELECT uri, MIN(played_at) AS first FROM play WHERE profile_id = ? GROUP BY uri) f
       JOIN album a ON a.uri = f.uri
      WHERE f.first >= ?
      ORDER BY f.first DESC`,
  ).all(profileId, since ?? "") as Record<string, unknown>[]).map((r) => ({
    uri: r.uri as string,
    artist: r.artist as string,
    title: r.title as string,
    coverProxyId: (r.cover as string | null) ?? null,
    firstPlayed: r.first as string,
    source: (r.source as string | null) ?? "seed",
  }));

  const sumSince = (fromIso: string) => Number((db.prepare(
    `SELECT COALESCE(SUM(heard_sec), 0) AS s FROM listen WHERE profile_id = ? AND started_at >= ?`,
  ).get(profileId, fromIso) as { s: number }).s);
  const win = db.prepare(
    `SELECT COALESCE(SUM(CASE WHEN deliberate = 1 THEN heard_sec END), 0) AS chosen,
            COALESCE(SUM(CASE WHEN deliberate = 0 THEN heard_sec END), 0) AS auto,
            COALESCE(SUM(completed), 0) AS completed, COUNT(*) AS listens
       FROM listen WHERE profile_id = ? AND started_at >= ?`,
  ).get(profileId, since ?? "") as Record<string, number>;
  const dailySec = new Array<number>(30).fill(0);
  for (const r of db.prepare(`SELECT started_at, heard_sec FROM listen WHERE profile_id = ? AND started_at >= ?`)
    .all(profileId, stripIso) as { started_at: string; heard_sec: number }[]) {
    const i = dayIndex.get(localDay(new Date(r.started_at)));
    if (i !== undefined) dailySec[i]! += r.heard_sec;
  }
  const listening: Listening = {
    todaySec: sumSince(today.toISOString()),
    weekSec: sumSince(daysAgo(6).toISOString()),
    monthSec: sumSince(daysAgo(29).toISOString()),
    windowSec: sumSince(since ?? ""),
    chosenSec: Number(win.chosen),
    autoSec: Number(win.auto),
    completed: Number(win.completed),
    listens: Number(win.listens),
    dailySec,
    since: (db.prepare(`SELECT MIN(started_at) AS m FROM listen WHERE profile_id = ?`).get(profileId) as { m: string | null }).m,
  };

  return {
    days,
    listening,
    plays: {
      today: count(today.toISOString()),
      week: count(daysAgo(6).toISOString()),
      month: count(daysAgo(29).toISOString()),
      all: Number((db.prepare(`SELECT COUNT(*) AS n FROM ${CHOICES} WHERE profile_id = ?`).get(profileId) as { n: number }).n),
    },
    daily,
    hours,
    topAlbums: topAlbums(db, profileId, since, limit),
    topTracks: topTracks(db, profileId, since, limit),
    topArtists,
    crate,
    firstPlays,
    discovered: firstPlays.filter((f) => f.source === "similar" || f.source === "chart").length,
  };
}
