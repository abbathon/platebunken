/**
 * His music videos as the kiosk sees them (docs/plans/2026-12-13-music-videos.md §3): the owner's
 * Jellyfin playlist, kept here, each video either served as Jellyfin has it or converted once.
 *
 *   - **Sync:** every 5 minutes and on "Synk nå", the playlist is read in order and kept in memory
 *     and in the store (setting `videoList`), so a restart has the list before Jellyfin answers.
 *     Taking a video out of the playlist hides it at the next sync; the file stays.
 *   - **Playable or not:** MP4 with H.264 (8-bit, at most 1080p) and AAC is served as it is. Anything
 *     else is converted by ffmpeg to 720p H.264 High / AAC MP4 with +faststart into VIDEO_CACHE_DIR,
 *     one at a time, keyed by Jellyfin's item id and etag, so a changed file is converted again. A
 *     failure is kept with its reason (setting `videoConvertFailures`) and not retried until the
 *     file changes or the parent says "Prøv igjen".
 *   - **Serving:** `/video/<id>` streams the converted copy, or proxies Jellyfin's static stream with
 *     Range passed through. The kiosk never sees Jellyfin's address or token. Only ids now in the
 *     playlist are served. `/video/<id>/cover` is Jellyfin's primary image, kept on disk by tag.
 *
 *   - **Frames and preview clip** (videoAssets.ts): an import brings its own; a video placed by hand
 *     gets them here, one at a time after the conversions, from the folder's copy when it can.
 *     `/video/<id>/frame/<n>` and `/video/<id>/preview` serve them.
 *   - **Loudness** (videoLoudness.ts): an import brings its own too. Any other video that plays is
 *     measured here once, after the conversions and the frames, one at a time, at low priority, and
 *     never while an import runs (`importing`); the next sync goes on with what is left. So the
 *     videos that were here before measuring was are done by themselves.
 *   - **First seen:** every sync stamps a video's first day on his list (`video_choice`), for "Nytt!".
 *
 * Never throws at a caller: Jellyfin down means the last list, and /admin says why.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { createReadStream, existsSync, type Dirent, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { Readable, pipeline } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { setSettings, settings } from "../store/crate.ts";
import type { Jellyfin, JfItem } from "./jellyfin.ts";
import { diskNow, type DiskNow } from "./disk.ts";
import { runProc, whyFailed, type RunProc } from "./proc.ts";
import { type Assets, assetsDir, frameName, importKey, isAssetKey, itemKey, makeAssets, pruneAssets, readAssets } from "./videoAssets.ts";
import { measureLoudness, readLoudness } from "./videoLoudness.ts";
import { byJellyfinId, imports } from "../store/videoImport.ts";
import { markSeen } from "../store/videoChoice.ts";

export const SYNC_EVERY_MS = 5 * 60_000;
export const CONVERT_TIMEOUT_MS = 45 * 60_000;
const LIST_KEY = "videoList";
const FAIL_KEY = "videoConvertFailures";

export type VideoKind = "playable" | "convert";

export interface VideoEntry {
  id: string;
  entryId: string | null;
  title: string;
  artist: string;
  durationSec: number | null;
  imageTag: string | null;
  path: string | null;
  kind: VideoKind;
  /** Why it must be converted ("hevc, 2160p i mkv"), or null when it plays as it is. */
  why: string | null;
  /** Playable as it is, or its converted copy is on disk. */
  ready: boolean;
  converting: boolean;
  /** The last conversion failed, and why. */
  failed: string | null;
  /** Its frames and preview clip: `yt_<YouTube id>` for an import, `jf_<id>` for one placed by hand. */
  key: string;
  /** What is made of them so far, or null. */
  assets: Assets | null;
  /** How loud it is (LUFS), or null while it has not been measured. */
  lufs: number | null;
}

/** Whether Chromium on the kiosk plays the file as it is (research 22 §4, §8). */
export function classify(it: Pick<JfItem, "container" | "video" | "audio">): { kind: VideoKind; why: string | null } {
  const containers = (it.container ?? "").toLowerCase().split(",").map((s) => s.trim());
  const v = it.video, a = it.audio;
  const problems: string[] = [];
  if (!v) problems.push("ukjent bilde");
  else {
    if (v.codec !== "h264") problems.push(v.codec || "ukjent bilde");
    if (v.bitDepth !== null && v.bitDepth > 8) problems.push(`${v.bitDepth}-bit`);
    if (v.height > 1080 || v.width > 1920) problems.push(`${v.height}p`);
  }
  if (a && a.codec !== "aac") problems.push(a.codec || "ukjent lyd");
  const mp4 = containers.includes("mp4") || containers.includes("m4v");
  if (!problems.length && mp4) return { kind: "playable", why: null };
  return { kind: "convert", why: `${problems.join(", ")}${problems.length ? " " : ""}i ${containers[0] || "ukjent format"}`.trim() };
}

/** The converted copy's file name: item id and etag, nothing a path could be built from. */
export const convertedName = (id: string, etag: string | null) =>
  `${id.replace(/[^A-Za-z0-9]/g, "")}-${(etag ?? "x").replace(/[^A-Za-z0-9]/g, "").slice(0, 64) || "x"}.mp4`;

/**
 * What a conversion may keep as it is: a stream already in the kiosk's format is copied, not
 * encoded again. Copying takes seconds where encoding takes minutes, and loses nothing.
 */
export interface Keep { video: boolean; audio: boolean }

/** H.264 at 8 bits and at most 1080p plays as it is; AAC sounds as it is. */
export function keepOf(it: Pick<JfItem, "video" | "audio">): Keep {
  const v = it.video, a = it.audio;
  return {
    video: !!v && v.codec === "h264" && (v.bitDepth === null || v.bitDepth <= 8) && v.height <= 1080 && v.width <= 1920,
    audio: !!a && a.codec === "aac",
  };
}

/**
 * The ffmpeg arguments for a kiosk copy: H.264 and AAC in MP4, the index first. What is already
 * right is copied (`keep`); what is not is encoded: 720p at most, H.264 High, AAC 160k stereo.
 */
export function convertArgs(input: string, output: string, authorization: string | null, keep: Keep = { video: false, audio: false }): string[] {
  return [
    "-hide_banner", "-nostdin", "-loglevel", "error", "-y",
    ...(authorization ? ["-headers", `Authorization: ${authorization}\r\n`] : []),
    "-i", input,
    "-map", "0:v:0", "-map", "0:a:0?",
    ...(keep.video ? ["-c:v", "copy"] : [
      "-vf", "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "22",
    ]),
    ...(keep.audio ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "160k", "-ac", "2"]),
    "-movflags", "+faststart", "-f", "mp4", output,
  ];
}

/** A file in the folder by name, a few levels down (hand-placed files may sit in subfolders). */
export function findInDir(dir: string, name: string, depth = 4): string | null {
  let entries: Dirent[];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) if (e.isFile() && e.name === name) return join(dir, e.name);
  if (depth <= 0) return null;
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith(".")) continue;
    const hit = findInDir(join(dir, e.name), name, depth - 1);
    if (hit) return hit;
  }
  return null;
}

interface Kept { at: string | null; items: JfItem[] }
type Failures = Record<string, { reason: string; at: string }>;

export interface VideoLibraryDeps {
  db: DatabaseSync;
  jellyfin: Jellyfin;
  cacheDir: string;
  videoDir: string;
  ffmpegBin: string;
  /** An import is running (videoImport.ts): measuring waits until it is done. */
  importing?: () => boolean;
  run?: RunProc;
  /** The room left where the store lives (disk.ts). */
  disk?: () => DiskNow | null;
  log?: (m: string) => void;
}

export type VideoLibrary = ReturnType<typeof createVideoLibrary>;

export function createVideoLibrary(d: VideoLibraryDeps) {
  const run = d.run ?? runProc;
  const disk = d.disk ?? (() => diskNow());
  const log = d.log ?? ((m: string) => console.log(`[videos] ${m}`));
  const convDir = join(d.cacheDir, "converted");
  const coverDir = join(d.cacheDir, "covers");
  const kept = (): Kept => {
    const k = settings(d.db)[LIST_KEY] as Kept | undefined;
    return k && Array.isArray(k.items) ? k : { at: null, items: [] };
  };
  let list: Kept = kept();
  let syncError: string | null = null;
  let syncing: Promise<void> | null = null;
  let converting: string | null = null;
  let converter: Promise<void> | null = null;
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  /** Failures the store would not take (a full disk). Kept here, or the same video would be tried again at once, for ever. */
  const unsaved: Failures = {};
  const failures = (): Failures => ({ ...(settings(d.db)[FAIL_KEY] as Failures | undefined), ...unsaved });
  function noteFailure(key: string, reason: string): void {
    unsaved[key] = { reason, at: new Date().toISOString() };
    try {
      setSettings(d.db, { [FAIL_KEY]: failures() });
      for (const k of Object.keys(unsaved)) delete unsaved[k];
    } catch (e) { log(`the failure is not stored: ${(e as Error).message}`); }
  }
  /** The children's music lives on this disk. A video can wait; the next sync looks again. */
  let saidFull = false;
  function full(): boolean {
    const low = !!disk()?.low;
    if (low && !saidFull) log("the disk is almost full; the videos wait for room");
    saidFull = low;
    return low;
  }
  const keyOf = (it: JfItem) => convertedName(it.id, it.etag);
  const convertedPath = (it: JfItem) => join(convDir, keyOf(it));

  /** The asset key: an import's YouTube id when it has one, else the Jellyfin id. */
  const assetKey = (id: string) => { const r = byJellyfinId(d.db, id); return r ? importKey(r.youtubeId) : itemKey(id); };

  function entry(it: JfItem, fails: Failures): VideoEntry {
    const c = classify(it);
    const ready = c.kind === "playable" || existsSync(convertedPath(it));
    const key = assetKey(it.id), dir = assetsDir(d.cacheDir, key);
    return {
      id: it.id, entryId: it.entryId, title: it.title, artist: it.artist, durationSec: it.durationSec, imageTag: it.imageTag,
      path: it.path, kind: c.kind, why: c.why, ready, converting: converting === it.id,
      failed: c.kind === "convert" && !ready ? fails[keyOf(it)]?.reason ?? null : null,
      key, assets: readAssets(dir), lufs: readLoudness(dir),
    };
  }

  /** Converted copies and covers no longer in the list are removed: the disk is small. */
  function prune(items: JfItem[]): void {
    const keepConv = new Set(items.map(keyOf));
    const keepCover = new Set(items.filter((i) => i.imageTag).map((i) => coverName(i)));
    for (const [dir, keep] of [[convDir, keepConv], [coverDir, keepCover]] as const) {
      let names: string[] = [];
      try { names = readdirSync(dir); } catch { continue; }
      for (const n of names) if (!keep.has(n) && !n.endsWith(".part")) rmSync(join(dir, n), { force: true });
    }
    // Frames: those of the list, and of every import still on its way or waiting for approval.
    pruneAssets(d.cacheDir, new Set([...items.map((i) => assetKey(i.id)), ...imports(d.db).map((r) => importKey(r.youtubeId))]));
  }

  /** Frames that could not be made, by key: not tried again until a restart. */
  const assetFailed = new Set<string>();

  async function assetsOne(it: JfItem, key: string): Promise<void> {
    const local = it.path ? findInDir(d.videoDir, basename(it.path)) : null;
    const conv = convertedPath(it);
    let input = local ?? (existsSync(conv) ? conv : null), auth: string | null = null;
    if (!input) { const src = await d.jellyfin.streamSource(it.id); input = src.url; auth = src.authorization; }
    await makeAssets({ run, ffmpegBin: d.ffmpegBin, input, auth, durationSec: it.durationSec ?? 0, dir: assetsDir(d.cacheDir, key) });
    log(`frames made for ${it.id}`);
  }

  /** Loudness that could not be measured, by key: not tried again until a restart. */
  const loudnessFailed = new Set<string>();
  /** The measurement running now, if any. */
  let measuring: Promise<unknown> | null = null;

  /** From the copy he hears: the converted one (it is on local disk), else the file, else the stream. */
  async function loudnessOne(it: JfItem, key: string): Promise<void> {
    const conv = convertedPath(it);
    let input = existsSync(conv) ? conv : it.path ? findInDir(d.videoDir, basename(it.path)) : null, auth: string | null = null;
    if (!input) { const src = await d.jellyfin.streamSource(it.id); input = src.url; auth = src.authorization; }
    // Asked again: an import may have started while Jellyfin answered. The next sync measures it.
    if (d.importing?.()) return;
    const lufs = await measureLoudness({ run, ffmpegBin: d.ffmpegBin, input, auth, dir: assetsDir(d.cacheDir, key) });
    log(`${it.id} measured: ${lufs} LUFS`);
  }

  async function convertOne(it: JfItem): Promise<void> {
    mkdirSync(convDir, { recursive: true });
    const out = convertedPath(it);
    const part = `${out}.part`;
    const local = it.path ? findInDir(d.videoDir, basename(it.path)) : null;
    let input = local, auth: string | null = null;
    if (!input) {
      const src = await d.jellyfin.streamSource(it.id);
      input = src.url; auth = src.authorization;
    }
    converting = it.id;
    log(`converting ${it.id} (${classify(it).why})`);
    const r = await run(d.ffmpegBin, convertArgs(input, part, auth, keepOf(it)), { timeoutMs: CONVERT_TIMEOUT_MS, maxStdout: 64 * 1024 });
    converting = null;
    if (r.code === 0 && existsSync(part) && statSync(part).size > 0) {
      renameSync(part, out);
      const f = failures();
      if (f[keyOf(it)]) { delete f[keyOf(it)]; setSettings(d.db, { [FAIL_KEY]: f }); }
      log(`converted ${it.id}`);
      return;
    }
    rmSync(part, { force: true });
    // Never the token: it is in the arguments, not in ffmpeg's error lines, but say so anyway.
    const reason = whyFailed(r, "ffmpeg").replace(/MediaBrowser Token="[^"]*"/g, "<token>");
    noteFailure(keyOf(it), reason);
    log(`conversion of ${it.id} failed: ${reason}`);
  }

  /** Convert what needs it, then frames, then loudness: one at a time, in playlist order. One loop at a time. */
  function convertAll(): Promise<void> {
    if (converter) return converter;
    converter = (async () => {
      for (;;) {
        if (stopped) return;
        const fails = failures();
        const next = list.items.find((it) => classify(it).kind === "convert" && !existsSync(convertedPath(it)) && !fails[keyOf(it)]);
        if (!next) {
          // Then the frames of anything on the list without them (a video placed by hand).
          const bare = list.items.find((it) => {
            const k = assetKey(it.id);
            return !!it.durationSec && !assetFailed.has(k) && !readAssets(assetsDir(d.cacheDir, k));
          });
          if (bare) {
            if (full()) return;
            const k = assetKey(bare.id);
            try { await assetsOne(bare, k); } catch (e) { assetFailed.add(k); log(`frames for ${bare.id} failed: ${(e as Error).message}`); }
            continue;
          }
          // Last, how loud each one that plays is: never beside an import.
          if (d.importing?.()) return;
          const unheard = list.items.find((it) => {
            const k = assetKey(it.id);
            return (classify(it).kind === "playable" || existsSync(convertedPath(it)))
              && !loudnessFailed.has(k) && readLoudness(assetsDir(d.cacheDir, k)) === null;
          });
          if (!unheard) return;
          const k = assetKey(unheard.id);
          measuring = loudnessOne(unheard, k).catch((e: Error) => {
            loudnessFailed.add(k);
            log(`${unheard.id} could not be measured, and plays as if it were loud: ${e.message}`);
          });
          await measuring;
          measuring = null;
          continue;
        }
        if (full()) return;
        try { await convertOne(next); } catch (e) {
          converting = null;
          log(`conversion of ${next.id} failed: ${(e as Error).message}`);
          noteFailure(keyOf(next), (e as Error).message);
        }
      }
    })().catch((e: Error) => {
      // Nobody waits for this loop, so an error out of it would end the server. The next sync goes on.
      log(`the videos stopped here until the next sync: ${e.message}`);
    }).finally(() => { converter = null; });
    return converter;
  }

  function sync(): Promise<void> {
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        const items = await d.jellyfin.playlistItems();
        list = { at: new Date().toISOString(), items };
        setSettings(d.db, { [LIST_KEY]: list });
        markSeen(d.db, items.map((i) => i.id));
        syncError = null;
        prune(items);
      } catch (e) {
        syncError = (e as Error).message;
        log(`sync failed: ${syncError}`);
      }
    })().finally(() => { syncing = null; });
    return syncing.then(() => { void convertAll(); });
  }

  const find = (id: string) => list.items.find((i) => i.id === id) ?? null;
  const coverName = (it: JfItem) => `${it.id.replace(/[^A-Za-z0-9]/g, "")}-${(it.imageTag ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 64)}.jpg`;

  async function serveVideo(req: IncomingMessage, res: ServerResponse, id: string): Promise<void> {
    const it = find(id);
    if (!it) return notFound(res);
    const conv = convertedPath(it);
    if (existsSync(conv)) return serveFile(req, res, conv, "video/mp4");
    if (classify(it).kind !== "playable") return notFound(res, 409, "not ready");
    const ac = new AbortController();
    res.on("close", () => ac.abort());
    const range = typeof req.headers.range === "string" ? req.headers.range : null;
    let up: Response;
    try {
      up = await d.jellyfin.stream(id, range, ac.signal);
    } catch (e) {
      log(`stream ${id}: ${(e as Error).message}`);
      return notFound(res, 502, "jellyfin did not answer");
    }
    if (up.status !== 200 && up.status !== 206 && up.status !== 416) {
      await up.body?.cancel().catch(() => {});
      return notFound(res, 502, `jellyfin answered ${up.status}`);
    }
    res.statusCode = up.status;
    for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "last-modified", "etag"]) {
      const v = up.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    if (!up.headers.get("accept-ranges")) res.setHeader("accept-ranges", "bytes");
    res.setHeader("cache-control", "private, max-age=0");
    if (req.method === "HEAD" || !up.body) { await up.body?.cancel().catch(() => {}); res.end(); return; }
    Readable.fromWeb(up.body as WebReadableStream).on("error", () => res.destroy()).pipe(res);
  }

  async function serveCover(res: ServerResponse, id: string): Promise<void> {
    const it = find(id);
    if (!it || !it.imageTag) return notFound(res);
    const file = join(coverDir, coverName(it));
    if (!existsSync(file)) {
      let r: Response;
      try { r = await d.jellyfin.image(id, it.imageTag); } catch { return notFound(res, 502, "jellyfin did not answer"); }
      if (!r.ok) { await r.body?.cancel().catch(() => {}); return notFound(res, r.status === 404 ? 404 : 502, "no cover"); }
      const bytes = Buffer.from(await r.arrayBuffer());
      mkdirSync(coverDir, { recursive: true });
      writeFileSync(`${file}.part`, bytes);
      renameSync(`${file}.part`, file);
    }
    res.statusCode = 200;
    res.setHeader("content-type", "image/jpeg");
    // The tag is in the file name; the URL stays the same, so a day, not a year.
    res.setHeader("cache-control", "private, max-age=86400");
    res.setHeader("content-length", statSync(file).size);
    // `pipeline`, not `.pipe`: a cover pruned since the check above would otherwise throw an
    // unhandled stream error and end the server, and an aborted request would keep the file open.
    pipeline(createReadStream(file), res, () => {});
  }

  /** A frame or the preview clip, by asset key: only from the assets folder, only known names. */
  function serveAsset(req: IncomingMessage, res: ServerResponse, key: string, what: "preview" | number): void {
    if (!isAssetKey(key)) return notFound(res);
    const file = join(assetsDir(d.cacheDir, key), what === "preview" ? "preview.mp4" : frameName(what));
    if ((typeof what === "number" && !(Number.isInteger(what) && what >= 0 && what < 32)) || !existsSync(file)) return notFound(res);
    // A day: a re-made set keeps its names, and a new import has a new key.
    serveFile(req, res, file, what === "preview" ? "video/mp4" : "image/jpeg", "private, max-age=86400");
  }

  return {
    /** His list, in playlist order. */
    list(): VideoEntry[] { const f = failures(); return list.items.map((it) => entry(it, f)); },
    has: (id: string) => !!find(id),
    item: (id: string) => find(id),
    /** Read the playlist now. Resolves when the list is read (conversion goes on behind it). */
    sync,
    status() {
      return { syncedAt: list.at, error: syncError, syncing: !!syncing, converting, items: this.list() };
    },
    /** "Prøv igjen" on a video that would not convert. */
    retryConversion(id: string): boolean {
      const it = find(id);
      if (!it) return false;
      delete unsaved[keyOf(it)];
      const f = failures();
      delete f[keyOf(it)];
      setSettings(d.db, { [FAIL_KEY]: f });
      void convertAll();
      return true;
    },
    /** Forget a converted copy (its file is being deleted). */
    dropConverted(id: string): void { const it = find(id); if (it) rmSync(convertedPath(it), { force: true }); },
    serveVideo,
    serveCover,
    serveAsset,
    /** Resolves when no measurement is running: an import waits for this, a few seconds at most. */
    measured: async (): Promise<void> => { await measuring; },
    /** The asset key of a video on the list (its frames and clip), or null. */
    keyOf: (id: string) => (find(id) ? assetKey(id) : null),
    start(): void {
      stopped = false;
      void sync();
      timer = setInterval(() => void sync(), SYNC_EVERY_MS);
      timer.unref();
    },
    stop(): void { stopped = true; if (timer) clearInterval(timer); timer = null; },
    /** For the tests: the conversion queue has run dry. */
    idle: async () => { while (converter || syncing) await (converter ?? syncing); },
  };
}

function notFound(res: ServerResponse, code = 404, error = "not found"): void {
  if (res.headersSent) { res.destroy(); return; }
  const body = JSON.stringify({ ok: false, error });
  res.statusCode = code;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(body);
}

/**
 * A file from local disk with Range (one range; what a <video> element asks for). 206 with
 * Content-Range for a range, 416 for one past the end, 200 otherwise.
 */
export function serveFile(req: IncomingMessage, res: ServerResponse, path: string, type: string, cache = "private, max-age=0"): void {
  const size = statSync(path).size;
  res.setHeader("accept-ranges", "bytes");
  res.setHeader("content-type", type);
  res.setHeader("cache-control", cache);
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? "").trim());
  let start = 0, end = size - 1, partial = false;
  if (m && (m[1] || m[2])) {
    partial = true;
    if (m[1]) { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
    else { start = Math.max(0, size - Number(m[2])); }
    if (start >= size || start > end) {
      res.statusCode = 416;
      res.setHeader("content-range", `bytes */${size}`);
      res.end();
      return;
    }
  }
  res.statusCode = partial ? 206 : 200;
  if (partial) res.setHeader("content-range", `bytes ${start}-${end}/${size}`);
  res.setHeader("content-length", size === 0 ? 0 : end - start + 1);
  if (req.method === "HEAD" || size === 0) { res.end(); return; }
  // `pipeline`, not `.pipe`: every seek aborts a request, and `.pipe` leaves the file open.
  pipeline(createReadStream(path, { start, end }), res, () => {});
}
