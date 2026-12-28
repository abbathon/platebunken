/**
 * His music videos' routes (docs/plans/2026-12-13-music-videos.md §3), called from one line in
 * app.ts like chatRoutes.ts.
 *
 * The child's side, for VIDEO_PROFILE_ID only, and only while the parent has videos switched on
 * (`videosEnabled`, default off: 404 for everything below until then):
 *   GET  /api/videos                 { open, videos }: his list, his order (new, then most watched,
 *                                    then the playlist's), each with its picture, frames, preview
 *                                    clip, record, plays and gain (the factor that makes it as loud
 *                                    as his records, videoLoudness.ts). Outside the video hours: open false,
 *                                    no videos.
 *   POST /api/videos/watched { id }  he watched it (the page says so once per viewing)
 *   GET  /video/<id>                 the video, with Range (videoLibrary.ts); only ids now on the list
 *   GET  /video/<id>/cover           its thumbnail (YouTube's, through Jellyfin)
 *   GET  /video/<id>/frame/<n>       one of its frames
 *   GET  /video/<id>/preview         its 3-second silent preview clip
 *
 * The parent's side, /admin → Videoer, behind /admin's login (every /api/review route is):
 *   GET  /api/review/videos                 settings, the list, the queue, his records, yt-dlp, the last failure
 *   POST /api/review/videos/settings { enabled?, hours? }   on/off, and the hours (null: always)
 *   POST /api/review/videos/import { text } YouTube links, one or more, videos or playlists
 *   POST /api/review/videos/approve { importId, record?, picture? }  onto his list
 *   POST /api/review/videos/reject { importId }   "Avvis": the file is deleted
 *   POST /api/review/videos/choice { id, record?, picture? }   record: null = match, "" = none, else a uri
 *   POST /api/review/videos/retry { id }    a failed import again
 *   POST /api/review/videos/convert-retry { id }  a video that would not convert, again
 *   POST /api/review/videos/sync            read the playlist now ("Synk nå")
 *   POST /api/review/videos/remove { id }   "Fjern fra lista": out of the playlist, the file stays
 *   POST /api/review/videos/delete { id, confirm: true }  "Slett fila"
 *   GET  /api/review/videos/asset/<key>/<n | preview>  frames and clips, also of a video not yet approved
 *   POST /api/review/videos/follow { url }   follow an unlisted YouTube playlist: new videos every hour
 *   POST /api/review/videos/unfollow { listId }
 *   POST /api/review/videos/follow/check     look at the followed playlists now
 *   POST /api/review/videos/find             ask Jellyfin now for the videos it has not found yet
 *   POST /api/review/videos/suggest          "Finn forslag": look up videos for his most-played songs
 *   POST /api/review/videos/suggest/skip { youtubeId }  "Ikke denne": never offered again
 *
 * Downloading is never reachable from a kiosk: no child route here starts an import.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { Profile } from "../store/profiles.ts";
import { choices, recordWatch, setChoice, watchCounts } from "../store/videoChoice.ts";
import { body, json } from "./http.ts";
import { wireCrate } from "./crate.ts";
import { asleepNow } from "./bedtime.ts";
import { load, save, videoHours, videosOpen } from "./settings.ts";
import { artistTitle } from "./videoImport.ts";
import { importKey, readAssets, assetsDir, FRAME_COUNT } from "./videoAssets.ts";
import { gainFor } from "./videoLoudness.ts";
import type { VideoEntry, VideoLibrary } from "./videoLibrary.ts";
import type { VideoImporter } from "./videoImport.ts";
import type { VideoSuggester } from "./videoSuggest.ts";
import { recordFor, type CrateRecord } from "./videoRecords.ts";

export interface VideoFeature {
  profileId: string;
  library: VideoLibrary;
  importer: VideoImporter;
  /** Where the frames are (VIDEO_CACHE_DIR), for a video not yet on the list. */
  cacheDir: string;
  /** Videos suggested from his records (videoSuggest.ts). Optional: tests may leave it out. */
  suggester?: VideoSuggester;
}

export const isVideoChildRoute = (route: string): boolean =>
  route === "/api/videos" || route.startsWith("/api/videos/") || route.startsWith("/video/");
const ID = /^[A-Za-z0-9-]{1,64}$/;
/** "Nytt!" for this long after it reached his list, until he has watched it. */
export const NEW_FOR_MS = 7 * 24 * 3600_000;

const coverUrl = (id: string, tag: string | null) => (tag ? `/video/${id}/cover?t=${encodeURIComponent(tag)}` : null);

export interface VideoCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  videos: VideoFeature | null;
}

/** May he begin a video now: inside the video hours, and not after bedtime. His page and /admin get the same answer. */
const openNow = (db: DatabaseSync, profileId: string): boolean =>
  videosOpen(load(db, profileId).videoHours) && !asleepNow(db, profileId);

type Cover = { sm: string; lg: string } | null;
type WireRecord = { uri: string; artist: string; title: string; cover: Cover };
const crateOf = (db: DatabaseSync, profileId: string): (CrateRecord & { cover: Cover })[] =>
  wireCrate(db, profileId).slots.map((s) => s.album);
const wireRecord = (r: CrateRecord & { cover: Cover }): WireRecord => ({ uri: r.uri, artist: r.artist, title: r.title, cover: r.cover });

/** The tile's picture: the chosen frame, else the thumbnail, else the first frame. */
function pictureUrl(v: VideoEntry, picture: number | null): string | null {
  const n = v.assets?.frames ?? 0;
  if (picture !== null && picture < n) return `/video/${v.id}/frame/${picture}`;
  return coverUrl(v.id, v.imageTag) ?? (n ? `/video/${v.id}/frame/0` : null);
}

/**
 * His list, in his order: new ones he has not watched first (newest first), then the most watched,
 * then the playlist's own order. The same rules as his records' "Nytt" and most-played.
 */
export function childList(db: DatabaseSync, f: Pick<VideoFeature, "profileId" | "library">, at = Date.now()) {
  const crate = crateOf(db, f.profileId);
  const chosen = choices(db), plays = watchCounts(db, f.profileId);
  const rows = f.library.list().map((v, order) => {
    const c = chosen.get(v.id);
    const { record } = recordFor(v, c?.recordUri ?? null, crate);
    const n = plays.get(v.id) ?? 0;
    const seen = c?.firstSeen ? Date.parse(c.firstSeen) : NaN;
    const isNew = n === 0 && Number.isFinite(seen) && at - seen < NEW_FOR_MS;
    return {
      id: v.id, title: v.title, artist: v.artist, durationSec: v.durationSec, ready: v.ready,
      picture: pictureUrl(v, c?.picture ?? null),
      frames: Array.from({ length: v.assets?.frames ?? 0 }, (_, i) => `/video/${v.id}/frame/${i}`),
      preview: v.assets?.preview ? `/video/${v.id}/preview` : null,
      record: record ? wireRecord(record) : null,
      gain: gainFor(v.lufs), plays: n, isNew, order, seen: Number.isFinite(seen) ? seen : 0,
    };
  });
  rows.sort((a, b) => (Number(b.isNew) - Number(a.isNew)) || (a.isNew ? b.seen - a.seen : 0) || (b.plays - a.plays) || (a.order - b.order));
  return rows.map(({ order: _o, seen: _s, ...r }) => r);
}

export async function handleVideos(c: VideoCtx): Promise<boolean> {
  const { db, req, res, route, method, profile, videos } = c;

  /* ── his kiosk ─────────────────────────────────────────────────────── */
  if (isVideoChildRoute(route)) {
    if (!videos || profile.id !== videos.profileId || !load(db, profile.id).videosEnabled) {
      return json(res, 404, { ok: false, error: "not found" }), true;
    }
    if (route === "/api/videos" && method === "GET") {
      const open = openNow(db, profile.id);
      return json(res, 200, { open, videos: open ? childList(db, videos) : [] }), true;
    }
    if (route === "/api/videos/watched" && method === "POST") {
      const p = await body(req);
      const id = typeof p.id === "string" && ID.test(p.id) && videos.library.has(p.id) ? p.id : null;
      if (!id) return json(res, 404, { ok: false, error: "not on the list" }), true;
      recordWatch(db, profile.id, id);
      return json(res, 200, { ok: true }), true;
    }
    const m = /^\/video\/([^/]+)(?:\/(cover|preview|frame\/(\d{1,2})))?$/.exec(route);
    if (m && ID.test(m[1]) && (method === "GET" || method === "HEAD")) {
      const id = m[1], what = m[2];
      if (!what) await videos.library.serveVideo(req, res, id);
      else if (what === "cover") await videos.library.serveCover(res, id);
      else {
        const key = videos.library.keyOf(id);
        if (!key) return json(res, 404, { ok: false, error: "not found" }), true;
        videos.library.serveAsset(req, res, key, what === "preview" ? "preview" : Number(m[3]));
      }
      return true;
    }
    return json(res, 404, { ok: false, error: "not found" }), true;
  }

  /* ── /admin → Videoer ───────────────────────────────────────────────── */
  if (route !== "/api/review/videos" && !route.startsWith("/api/review/videos/")) return false;
  if (!videos) return json(res, 404, { ok: false, error: "music videos are off (no Jellyfin settings)" }), true;
  const { library, importer } = videos;
  const asset = (key: string, what: "preview" | number) => `/api/review/videos/asset/${key}/${what}`;

  const am = /^\/api\/review\/videos\/asset\/([A-Za-z0-9_-]{1,70})\/(preview|\d{1,2})$/.exec(route);
  if (am && (method === "GET" || method === "HEAD")) {
    library.serveAsset(req, res, am[1], am[2] === "preview" ? "preview" : Number(am[2]));
    return true;
  }

  if (route === "/api/review/videos" && method === "GET") {
    const st = library.status();
    const s = load(db, videos.profileId);
    const crate = crateOf(db, videos.profileId);
    const chosen = choices(db), plays = watchCounts(db, videos.profileId);
    const imported = new Set(importer.list().map((r) => r.jellyfinId).filter(Boolean));
    const framesOf = (key: string, a: { frames: number; preview: boolean } | null) => ({
      frames: Array.from({ length: a?.frames ?? 0 }, (_, i) => asset(key, i)),
      preview: a?.preview ? asset(key, "preview") : null,
    });
    return json(res, 200, {
      ok: true,
      profileId: videos.profileId,
      enabled: s.videosEnabled,
      hours: s.videoHours,
      openNow: openNow(db, videos.profileId),
      ytdlp: await importer.version(),
      lastFailure: importer.lastFailure(),
      busy: importer.busy(),
      frameCount: FRAME_COUNT,
      suggestions: videos.suggester?.status() ?? null,
      follows: importer.followed(),
      records: crate.map(wireRecord),
      sync: { at: st.syncedAt, error: st.error, syncing: st.syncing, converting: st.converting },
      list: st.items.map((v) => {
        const ch = chosen.get(v.id);
        const { record, auto } = recordFor(v, ch?.recordUri ?? null, crate);
        return {
          id: v.id, title: v.title, artist: v.artist, durationSec: v.durationSec, cover: coverUrl(v.id, v.imageTag),
          kind: v.kind, why: v.why, ready: v.ready, converting: v.converting, failed: v.failed, imported: imported.has(v.id),
          record: record ? { ...wireRecord(record), auto } : null, recordNone: ch?.recordUri === "",
          picture: ch?.picture ?? null, plays: plays.get(v.id) ?? 0, firstSeen: ch?.firstSeen ?? null,
          ...framesOf(v.key, v.assets),
        };
      }),
      imports: importer.list().map((r) => {
        const key = importKey(r.youtubeId);
        const waiting = r.state === "til_godkjenning";
        const guess = waiting ? recordFor(artistTitle({ title: r.title ?? "", channel: r.channel ?? "" }), null, crate).record : null;
        return {
          id: r.id, url: r.url, youtubeId: r.youtubeId, title: r.title, channel: r.channel, durationS: r.durationS, thumbnail: r.thumbnail,
          state: r.state, error: r.error, jellyfinId: r.jellyfinId, at: r.updatedAt,
          ...(waiting ? { ...framesOf(key, readAssets(assetsDir(videos.cacheDir, key))), suggested: guess ? wireRecord(guess) : null } : {}),
        };
      }),
    }), true;
  }
  if (method !== "POST") return json(res, 405, { ok: false, error: "POST" }), true;

  if (route === "/api/review/videos/import") {
    const p = await body(req, 64 * 1024);
    const text = typeof p.text === "string" ? p.text : "";
    if (!text.trim()) return json(res, 400, { ok: false, error: "Lim inn minst én YouTube-lenke." }), true;
    const out = await importer.add(text);
    if (!out.added && !out.existing.length && !out.errors.length) {
      return json(res, 400, { ok: false, error: "Ingen YouTube-lenker å hente.", bad: out.bad }), true;
    }
    return json(res, 200, {
      ok: true, added: out.added, bad: out.bad, errors: out.errors,
      existing: out.existing.map((r) => ({ youtubeId: r.youtubeId, title: r.title, state: r.state })),
    }), true;
  }
  const p = await body(req);

  if (route === "/api/review/videos/follow") {
    try {
      const f = await importer.follow(typeof p.url === "string" ? p.url : "");
      return json(res, 200, { ok: true, follow: f }), true;
    } catch (e) {
      return json(res, 400, { ok: false, error: (e as Error).message }), true;
    }
  }
  if (route === "/api/review/videos/unfollow") {
    const ok = typeof p.listId === "string" && importer.unfollow(p.listId);
    return json(res, ok ? 200 : 404, ok ? { ok: true } : { ok: false, error: "not followed" }), true;
  }
  if (route === "/api/review/videos/find") {
    const n = await importer.findPending();
    return json(res, 200, { ok: true, found: n }), true;
  }
  if (route === "/api/review/videos/follow/check") {
    void importer.checkFollowed();
    return json(res, 202, { ok: true }), true;
  }
  if (route === "/api/review/videos/suggest") {
    if (!videos.suggester) return json(res, 404, { ok: false, error: "not available" }), true;
    void videos.suggester.find();
    return json(res, 202, { ok: true, ...videos.suggester.status() }), true;
  }
  if (route === "/api/review/videos/suggest/skip") {
    const ok = !!videos.suggester && typeof p.youtubeId === "string" && videos.suggester.skip(p.youtubeId);
    return json(res, ok ? 200 : 400, ok ? { ok: true } : { ok: false, error: "youtubeId required" }), true;
  }

  if (route === "/api/review/videos/settings") {
    const patch: Record<string, unknown> = {};
    if (typeof p.enabled === "boolean") patch.videosEnabled = p.enabled;
    if (p.hours === null) patch.videoHours = null;
    else if (p.hours !== undefined) {
      const h = videoHours(p.hours);
      if (!h) return json(res, 400, { ok: false, error: "Tidene må være TT:MM, og ulike." }), true;
      patch.videoHours = h;
    }
    const s = save(db, patch, videos.profileId);
    return json(res, 200, { ok: true, enabled: s.videosEnabled, hours: s.videoHours, openNow: openNow(db, videos.profileId) }), true;
  }

  /** record: undefined leaves it, null is the server's match, "" is none, else a uri in his crate. */
  const choiceOf = (): { recordUri?: string | null; picture?: number | null } | string => {
    const out: { recordUri?: string | null; picture?: number | null } = {};
    if (p.record === null || p.record === "") out.recordUri = p.record as null | "";
    else if (typeof p.record === "string") {
      if (!crateOf(db, videos.profileId).some((r) => r.uri === p.record)) return "Plata står ikke i bunken hans.";
      out.recordUri = p.record;
    } else if (p.record !== undefined) return "Ukjent plate.";
    if (p.picture === null) out.picture = null;
    else if (p.picture !== undefined) {
      if (!Number.isInteger(p.picture) || (p.picture as number) < 0 || (p.picture as number) >= 32) return "Ukjent bilde.";
      out.picture = p.picture as number;
    }
    return out;
  };

  if (route === "/api/review/videos/approve" || route === "/api/review/videos/reject") {
    const importId = Number(p.importId);
    if (!Number.isInteger(importId)) return json(res, 400, { ok: false, error: "importId required" }), true;
    try {
      if (route.endsWith("/reject")) return json(res, 200, { ok: true, ...(await importer.reject(importId)) }), true;
      const ch = choiceOf();
      if (typeof ch === "string") return json(res, 400, { ok: false, error: ch }), true;
      await importer.approve(importId, ch);
      return json(res, 200, { ok: true }), true;
    } catch (e) {
      const msg = (e as Error).message;
      return json(res, msg === "not waiting for approval" ? 409 : 502, { ok: false, error: msg }), true;
    }
  }
  if (route === "/api/review/videos/retry") {
    const id = Number(p.id);
    if (!Number.isInteger(id)) return json(res, 400, { ok: false, error: "id required" }), true;
    const ok = importer.retry(id);
    return json(res, ok ? 200 : 409, ok ? { ok: true } : { ok: false, error: "only a failed import can be tried again" }), true;
  }
  if (route === "/api/review/videos/sync") {
    await library.sync();
    const st = library.status();
    return json(res, st.error ? 502 : 200, { ok: !st.error, error: st.error ?? undefined, at: st.syncedAt, count: st.items.length }), true;
  }
  const id = typeof p.id === "string" && ID.test(p.id) ? p.id : null;
  if (!id) return json(res, 400, { ok: false, error: "id required" }), true;
  try {
    if (route === "/api/review/videos/choice") {
      if (!library.has(id)) return json(res, 404, { ok: false, error: "not on the list" }), true;
      const ch = choiceOf();
      if (typeof ch === "string") return json(res, 400, { ok: false, error: ch }), true;
      setChoice(db, id, ch);
      return json(res, 200, { ok: true }), true;
    }
    if (route === "/api/review/videos/convert-retry") {
      return json(res, library.retryConversion(id) ? 200 : 404, { ok: library.has(id) }), true;
    }
    if (route === "/api/review/videos/remove") {
      await importer.removeFromList(id);
      return json(res, 200, { ok: true }), true;
    }
    if (route === "/api/review/videos/delete") {
      if (p.confirm !== true) return json(res, 400, { ok: false, error: "confirm: true required" }), true;
      const out = await importer.deleteFile(id);
      return json(res, 200, { ok: true, deleted: out.deleted }), true;
    }
  } catch (e) {
    const msg = (e as Error).message;
    return json(res, msg === "not found" || msg === "not in the playlist" ? 404 : 502, { ok: false, error: msg }), true;
  }
  return json(res, 404, { ok: false, error: "not found" }), true;
}
