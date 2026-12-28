/**
 * Importing his music videos from YouTube links (docs/plans/2026-12-13-music-videos.md §2).
 *
 * Parent-only: the routes are behind /admin's login, and nothing here is reachable from a kiosk.
 * The owner chose this for private household use, knowing it breaks YouTube's terms.
 *
 * One job at a time, oldest first (store/videoImport.ts):
 *
 *   1. henter      `yt-dlp -J`: metadata only. Live streams and anything over 15 minutes are refused
 *                  with a reason, before a byte is downloaded.
 *                  Then the download, at most 720p, preferring H.264 + AAC in MP4 (no conversion).
 *   2. konverterer only when YouTube had no such format: ffmpeg to 720p H.264 High / AAC MP4.
 *   3. i_jellyfin  `<Artist> - <Title> [<id>].mp4` with a `.nfo` (<musicvideo>) and a `-poster.jpg`
 *                  is written into VIDEO_DIR (the NAS folder Jellyfin reads), the video last and
 *                  by rename, so Jellyfin never sees half a file. Its frames and preview clip are
 *                  made from the local copy meanwhile (videoAssets.ts), and its loudness measured
 *                  (videoLoudness.ts). The job ends here: Jellyfin
 *                  does not notice files written to the NAS by another host, only at its scheduled
 *                  scan or one the parent starts, so waiting for it would hold up the queue. A
 *                  check every FIND_EVERY_MS (`findPending`) moves each one on when Jellyfin has it.
 *   4. til_godkjenning  waits for the parent, who sees its frames in /admin (owner, 2026-12-14:
 *                  some videos show what the song alone does not). Nothing reaches his list
 *                  before this.
 *   5. på_lista    approved: added to the owner's playlist, with the record and picture the parent
 *                  chose, and the list synced. "Avvis" deletes the file instead.
 *
 * A step already done is not done again on "Prøv igjen": a file on disk is not fetched twice, a
 * found id is not looked for again. Every process is spawned with an argument array (proc.ts),
 * never a shell string, and with a timeout. The work happens on local disk (VIDEO_CACHE_DIR) and
 * only the finished files go to the NAS.
 */
import type { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, sep } from "node:path";
import {
  byJellyfinId, enqueue, forgetImport, importById, imports, skipId, skippedIds, unskipIds, nextWaiting, resumeInterrupted, retryImport, updateImport,
  type NewImport, type VideoImport,
} from "../store/videoImport.ts";
import { setSettings, settings } from "../store/crate.ts";
import type { Jellyfin } from "./jellyfin.ts";
import type { VideoLibrary } from "./videoLibrary.ts";
import { convertArgs, findInDir, type Keep } from "./videoLibrary.ts";
import { copyFile } from "node:fs/promises";
import { runProc, whyFailed, type RunProc } from "./proc.ts";
import { diskNow, type DiskNow } from "./disk.ts";
import { sayOnce } from "./steady.ts";
import { assetsDir, importKey, makeAssets, readAssets } from "./videoAssets.ts";
import { measureLoudness, readLoudness } from "./videoLoudness.ts";
import { forgetChoice, setChoice } from "../store/videoChoice.ts";

export const MAX_DURATION_S = 15 * 60;
export const META_TIMEOUT_MS = 2 * 60_000;
export const DOWNLOAD_TIMEOUT_MS = 30 * 60_000;
export const CONVERT_TIMEOUT_MS = 45 * 60_000;
/** How long Jellyfin gets to find a new file, and how often it is asked. */
export const FIND_EVERY_MS = 2 * 60_000;
/** A pasted playlist is cut here: a parent's list, not a channel's whole history. */
export const PLAYLIST_MAX = 200;
/** How often a followed playlist is looked at for new videos. */
export const FOLLOW_EVERY_MS = 60 * 60_000;
/** At most this many followed playlists. */
export const FOLLOW_MAX = 10;

/**
 * A YouTube playlist the parent follows (owner, 2026-12-14): unlisted, so it needs no account.
 * Checked every hour; what is new on it is imported and waits for approval like a pasted link.
 * Kept in the setting `videoFollow`.
 */
export interface Followed {
  listId: string;
  url: string;
  title: string | null;
  addedAt: string;
  checkedAt: string | null;
  /** How many videos the playlist had at the last check. */
  count: number;
  error: string | null;
}
const FOLLOW_KEY = "videoFollow";

/**
 * At most 720p. H.264 + AAC in MP4 first (the kiosk plays it, nothing to convert); else any
 * video at most 720p, which step 2 converts.
 */
export const FORMAT = [
  "bv*[height<=720][vcodec^=avc1][ext=mp4]+ba[acodec^=mp4a][ext=m4a]",
  "b[height<=720][vcodec^=avc1][acodec^=mp4a][ext=mp4]",
  "bv*[height<=720]+ba",
  "b[height<=720]",
  "bv*+ba/b",
].join("/");

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const LIST_ID = /^[A-Za-z0-9_-]{10,64}$/;

export interface ParsedLinks {
  videos: { youtubeId: string; url: string }[];
  playlists: string[];
  /** Lines that were not a YouTube link this understands. */
  bad: string[];
}

export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/**
 * The paste box: one link per line (or several separated by spaces). youtube.com/watch?v=,
 * youtu.be/<id>, youtube.com/shorts/<id>, and youtube.com/playlist?list=. A watch link that also
 * carries `list=` is the one video, not its playlist. Everything is rebuilt from the id, so no
 * pasted text reaches yt-dlp.
 */
export function parseLinks(text: string): ParsedLinks {
  const out: ParsedLinks = { videos: [], playlists: [], bad: [] };
  const seen = new Set<string>();
  for (const raw of text.split(/\s+/).map((s) => s.trim()).filter(Boolean).slice(0, 500)) {
    let u: URL;
    try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { out.bad.push(raw); continue; }
    const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    let id: string | null = null, list: string | null = null;
    if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "watch") id = u.searchParams.get("v");
      else if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") id = parts[1] ?? null;
      else if (parts[0] === "playlist") list = u.searchParams.get("list");
    }
    if (id && YT_ID.test(id)) {
      if (!seen.has(id)) { seen.add(id); out.videos.push({ youtubeId: id, url: watchUrl(id) }); }
    } else if (list && LIST_ID.test(list)) {
      const pl = `https://www.youtube.com/playlist?list=${list}`;
      if (!out.playlists.includes(pl)) out.playlists.push(pl);
    } else out.bad.push(raw);
  }
  return out;
}

/** A file-name part: none of Jellyfin's or SMB's reserved characters, no control codes, not too long. */
export function safePart(s: string, max = 80): string {
  const clean = s.normalize("NFC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim();
  const cut = [...clean].slice(0, max).join("").trim();
  return cut.replace(/^[.\s]+|[.\s]+$/g, "") || "Ukjent";
}

export const fileBase = (artist: string, title: string, ytid: string) => `${safePart(artist)} - ${safePart(title)} [${ytid}]`;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/** Jellyfin's NFO for a music video: <musicvideo> with title, artist and year (research 22 §3). */
export function nfo(m: { title: string; artist: string; year: number | null; youtubeId: string }): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    "<musicvideo>",
    `  <title>${xml(m.title)}</title>`,
    `  <artist>${xml(m.artist)}</artist>`,
    ...(m.year ? [`  <year>${m.year}</year>`] : []),
    `  <uniqueid type="youtube">${xml(m.youtubeId)}</uniqueid>`,
    "</musicvideo>",
    "",
  ].join("\n");
}

const NOISE = /\s*[([](?:official\s*(?:music\s*)?(?:video|audio|lyric video|visualizer|hd video)|music video|lyric video|lyrics?|hd|4k|remastered(?: \d{4})?)[)\]]\s*/gi;

/**
 * Artist and title from yt-dlp's metadata: YouTube Music's `artist`/`track` when it has them, else
 * "Artist - Title" in the video's title, else the channel ("… - Topic" and "VEVO" trimmed).
 */
export function artistTitle(info: Record<string, unknown>): { artist: string; title: string } {
  const s = (k: string) => (typeof info[k] === "string" ? (info[k] as string).trim() : "");
  const vtitle = s("title").replace(NOISE, " ").replace(/\s+/g, " ").trim();
  const channel = (s("channel") || s("uploader")).replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim();
  const firstArtist = (s("artist") || s("creator")).split(/,\s*/)[0] ?? "";
  if (firstArtist && s("track")) return { artist: firstArtist, title: s("track").replace(NOISE, " ").trim() };
  const dash = vtitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash) return { artist: dash[1].trim(), title: dash[2].trim() };
  return { artist: firstArtist || channel || "Ukjent", title: vtitle || s("id") };
}

/** Why a video is refused before downloading, or null. */
export function refusal(info: Record<string, unknown>): string | null {
  const live = info.is_live === true || ["is_live", "is_upcoming", "post_live"].includes(String(info.live_status ?? ""));
  if (live) return "Direktesendinger hentes ikke";
  const d = typeof info.duration === "number" ? info.duration : null;
  if (d === null) return "Ukjent lengde (direktesending?)";
  if (d > MAX_DURATION_S) return `For lang: ${Math.round(d / 60)} min (grensen er 15 min)`;
  return null;
}

const yearOf = (info: Record<string, unknown>): number | null => {
  const ry = Number(info.release_year);
  if (Number.isInteger(ry) && ry > 1900 && ry < 2200) return ry;
  const ud = String(info.upload_date ?? "");
  return /^\d{8}$/.test(ud) ? Number(ud.slice(0, 4)) : null;
};

const isH264 = (c: string) => /^(avc1|h264)/i.test(c);
const isAac = (c: string) => /^(mp4a|aac)/i.test(c) || c === "none" || c === "";

export interface ImporterDeps {
  db: DatabaseSync;
  jellyfin: Jellyfin;
  library: Pick<VideoLibrary, "sync" | "item" | "has" | "dropConverted" | "measured">;
  videoDir: string;
  cacheDir: string;
  ytdlpBin: string;
  ffmpegBin: string;
  run?: RunProc;
  findEveryMs?: number;
  log?: (m: string) => void;
  /** The room left where the store lives (disk.ts). */
  disk?: () => DiskNow | null;
}

export type VideoImporter = ReturnType<typeof createVideoImporter>;

export function createVideoImporter(d: ImporterDeps) {
  const run = d.run ?? runProc;
  const log = d.log ?? ((m: string) => console.log(`[video-import] ${m}`));
  const findEvery = d.findEveryMs ?? FIND_EVERY_MS;
  const workRoot = join(d.cacheDir, "import");
  const say = sayOnce(log);
  const disk = d.disk ?? (() => diskNow());
  let loop: Promise<void> | null = null;
  let stopped = false;
  /** The queue stopped before it was empty (no room, or a store that cannot be written). The next look goes on. */
  let halted = false;
  let version: string | null | undefined;
  /**
   * The last real failure (setting `videoLastFailure`): yt-dlp, ffmpeg or Jellyfin going wrong, the
   * sign that a yt-dlp bump is due. A refusal (live, too long) is the rule working, not a failure.
   */
  const FAIL_KEY = "videoLastFailure";

  /** yt-dlp's own options, the same every time: no config file, no playlist, node for YouTube's JS. */
  const base = (): string[] => [
    "--ignore-config", "--no-playlist", "--js-runtimes", "node", "--no-progress",
    ...(d.ffmpegBin.includes("/") ? ["--ffmpeg-location", d.ffmpegBin] : []),
  ];

  class Refused extends Error {}

  async function metadata(job: VideoImport): Promise<Record<string, unknown>> {
    const r = await run(d.ytdlpBin, [...base(), "-J", "--", job.url], { timeoutMs: META_TIMEOUT_MS });
    if (r.code !== 0) throw new Error(whyFailed(r, "yt-dlp"));
    let info: Record<string, unknown>;
    try { info = JSON.parse(r.stdout) as Record<string, unknown>; } catch { throw new Error("yt-dlp: svarte ikke med JSON"); }
    const thumb = typeof info.thumbnail === "string" && /^https:\/\//.test(info.thumbnail) ? info.thumbnail : null;
    updateImport(d.db, job.id, {
      title: typeof info.title === "string" ? info.title.slice(0, 300) : null,
      channel: typeof info.channel === "string" ? info.channel.slice(0, 200) : typeof info.uploader === "string" ? info.uploader.slice(0, 200) : null,
      durationS: typeof info.duration === "number" ? Math.round(info.duration) : null,
      thumbnail: thumb,
    });
    const no = refusal(info);
    if (no) throw new Refused(no);
    return info;
  }

  /** Download into a scratch folder; returns the video file and the thumbnail (if any). */
  async function download(job: VideoImport, work: string): Promise<{ video: string; thumb: string | null; ready: boolean; keep: Keep }> {
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    const r = await run(d.ytdlpBin, [
      ...base(), "-f", FORMAT, "--merge-output-format", "mp4", "--concurrent-fragments", "4",
      "--write-thumbnail", "--convert-thumbnails", "jpg",
      "-o", join(work, `${job.youtubeId}.%(ext)s`),
      "--print", "after_move:%(.{vcodec,acodec,ext,height})j", "--no-simulate",
      "--", job.url,
    ], { timeoutMs: DOWNLOAD_TIMEOUT_MS, maxStdout: 1024 * 1024 });
    if (r.code !== 0) throw new Error(whyFailed(r, "yt-dlp"));
    const files = readdirSync(work);
    const video = files.find((f) => f.startsWith(job.youtubeId) && /\.(mp4|mkv|webm|mov|m4v)$/i.test(f));
    if (!video) throw new Error("yt-dlp: fant ingen videofil etter nedlasting");
    const thumb = files.find((f) => f.startsWith(job.youtubeId) && /\.jpe?g$/i.test(f)) ?? null;
    let got: Record<string, unknown> = {};
    const line = r.stdout.trim().split("\n").reverse().find((l) => l.trim().startsWith("{"));
    try { got = line ? JSON.parse(line) as Record<string, unknown> : {}; } catch { /* then convert, to be safe */ }
    const keep: Keep = {
      video: isH264(String(got.vcodec ?? "")) && Number(got.height ?? 9999) <= 1080,
      audio: /^(mp4a|aac)/i.test(String(got.acodec ?? "")),
    };
    const ready = extname(video).toLowerCase() === ".mp4" && keep.video && isAac(String(got.acodec ?? "x"));
    return { video: join(work, video), thumb: thumb ? join(work, thumb) : null, ready, keep };
  }

  /** Only what is not already right is encoded: a right stream is copied (seconds, not minutes). */
  async function convert(input: string, work: string, keep: Keep): Promise<string> {
    const out = join(work, "converted.mp4");
    const r = await run(d.ffmpegBin, convertArgs(input, out, null, keep), { timeoutMs: CONVERT_TIMEOUT_MS, maxStdout: 64 * 1024 });
    if (r.code !== 0 || !existsSync(out)) throw new Error(whyFailed(r, "ffmpeg"));
    return out;
  }

  /**
   * Copy (the NAS is another filesystem) to a hidden .part name, then rename: never half a file.
   * Asynchronous: a synchronous copy of a video over NFS would stall every request meanwhile.
   */
  async function place(from: string, to: string): Promise<void> {
    const part = join(dirname(to), `.${basename(to)}.part`);
    await copyFile(from, part);
    renameSync(part, to);
  }

  /** Jellyfin has the file now: on to the parent's approval, or straight on if it is on his list. */
  function found(job: VideoImport, jfId: string): void {
    updateImport(d.db, job.id, { jellyfinId: jfId });
    if (d.library.has(jfId)) {
      // Already on his list (put there by hand in Jellyfin): nothing to approve.
      updateImport(d.db, job.id, { state: "på_lista", error: null });
      return;
    }
    updateImport(d.db, job.id, { state: "til_godkjenning", error: null });
    log(`${job.youtubeId} waits for the parent's approval`);
  }

  let finding: Promise<number> | null = null;
  /**
   * Every video in the folder that Jellyfin has not found yet, asked for once each. Resolves with
   * how many it found. Never throws: Jellyfin away is a log line, and the next check asks again.
   */
  function findPending(): Promise<number> {
    if (halted) void resume();
    if (finding) return finding;
    finding = (async () => {
      let n = 0;
      try {
        const pending = imports(d.db).filter((j) => j.state === "i_jellyfin" && !j.jellyfinId && !!j.filePath);
        if (!pending.length) return 0;
        // One read of the library for all of them when the client can (the real one can).
        const files = d.jellyfin.filesByName ? await d.jellyfin.filesByName() : null;
        for (const job of pending) {
          if (stopped) break;
          const name = basename(job.filePath!);
          const id = files ? files.get(name) ?? null : await d.jellyfin.findByFileName(name);
          if (id) { found(job, id); n++; }
        }
      } catch (e) { log(`looking in Jellyfin: ${(e as Error).message}`); }
      return n;
    })().finally(() => { finding = null; });
    return finding;
  }

  async function runJob(job: VideoImport): Promise<void> {
    const work = join(workRoot, job.youtubeId);
    let filePath = job.filePath && existsSync(job.filePath) ? job.filePath : null;
    if (!filePath) {
      updateImport(d.db, job.id, { state: "henter", error: null });
      const info = await metadata(job);
      const { artist, title } = artistTitle(info);
      const got = await download(job, work);
      let video = got.video;
      if (!got.ready) {
        updateImport(d.db, job.id, { state: "konverterer" });
        video = await convert(got.video, work, got.keep);
      }
      const name = fileBase(artist, title, job.youtubeId);
      mkdirSync(d.videoDir, { recursive: true });
      writeFileSync(join(d.videoDir, `${name}.nfo`), nfo({ title, artist, year: yearOf(info), youtubeId: job.youtubeId }));
      const target = join(d.videoDir, `${name}.mp4`);
      // The frames from the local copy while the video goes to the NAS: neither waits for the other.
      // Then its loudness: after them, for making the frames empties the folder first.
      await Promise.all([
        assets(job, video, typeof info.duration === "number" ? info.duration : job.durationS ?? 0).then(() => loudness(job, video)),
        (async () => { if (got.thumb) await place(got.thumb, join(d.videoDir, `${name}-poster.jpg`)); await place(video, target); })(),
      ]);
      filePath = target;
      rmSync(work, { recursive: true, force: true });
      updateImport(d.db, job.id, { filePath });
    }
    // A retry of a video fetched before the frames existed: make them from the folder's copy.
    const made = assetsDir(d.cacheDir, importKey(job.youtubeId));
    if (!readAssets(made)) await assets(job, filePath, job.durationS ?? 0);
    if (readLoudness(made) === null) await loudness(job, filePath);
    updateImport(d.db, job.id, { state: "i_jellyfin", error: null });
    if (job.jellyfinId) { found(job, job.jellyfinId); return; }
    // One look now (Jellyfin may have it already); else the check every FIND_EVERY_MS finds it.
    const id = await d.jellyfin.findByFileName(basename(filePath)).catch(() => null);
    if (id) found(job, id);
  }

  /** The frames and the preview clip. Never fails the import: without them the tile still has its picture. */
  async function assets(job: VideoImport, input: string, durationSec: number): Promise<void> {
    if (!durationSec) return;
    try {
      await makeAssets({ run, ffmpegBin: d.ffmpegBin, input, durationSec, dir: assetsDir(d.cacheDir, importKey(job.youtubeId)) });
    } catch (e) {
      log(`${job.youtubeId}: no frames (${(e as Error).message})`);
    }
  }

  /** How loud it is. Never fails the import either: the library measures it again once it is on his list. */
  async function loudness(job: VideoImport, input: string): Promise<void> {
    try {
      await measureLoudness({ run, ffmpegBin: d.ffmpegBin, input, dir: assetsDir(d.cacheDir, importKey(job.youtubeId)) });
    } catch (e) {
      log(`${job.youtubeId}: not measured (${(e as Error).message})`);
    }
  }

  /** Never rejects: nobody waits for it, and an error nobody hears ends the server (review B2). */
  function kick(): Promise<void> {
    if (loop) return loop;
    halted = false;
    loop = work()
      .catch((e) => { halted = true; say.fault(`the queue rests: ${(e as Error).message}`); })
      .finally(() => { loop = null; });
    return loop;
  }

  async function work(): Promise<void> {
    for (;;) {
      if (stopped) return;
      const job = nextWaiting(d.db);
      if (!job) return;
      // The children's music lives on this disk. A video can wait.
      if (disk()?.low) throw new Error("the disk is almost full; the imports wait for room");
      // The library starts no measurement while this loop runs; one it had started ends first.
      await d.library.measured();
      try {
        await runJob(job);
      } catch (e) {
        const message = (e as Error).message.slice(0, 500);
        log(`${job.youtubeId} failed: ${message}`);
        // The download first, whatever failed: on a full disk what follows cannot be written before it is gone.
        rmSync(join(workRoot, job.youtubeId), { recursive: true, force: true });
        updateImport(d.db, job.id, { state: "feilet", error: message });
        if (!(e instanceof Refused)) setSettings(d.db, { [FAIL_KEY]: { at: new Date().toISOString(), message: `${job.title ?? job.youtubeId}: ${message}` } });
      }
    }
  }

  /** What was left half-way, by a restart or by a store that could not be written, waits again; and the queue goes on. */
  function resume(): Promise<void> {
    if (loop) return loop;
    try {
      const n = resumeInterrupted(d.db);
      if (n) log(`${n} interrupted ${n === 1 ? "import waits" : "imports wait"} again`);
    } catch (e) {
      halted = true;
      say.fault(`the queue rests: ${(e as Error).message}`);
      return Promise.resolve();
    }
    return kick();
  }

  /** `yt-dlp --flat-playlist -J`: the playlist's videos, without downloading any. */
  async function expandPlaylist(url: string): Promise<NewImport[]> {
    return (await readPlaylist(url)).items;
  }

  async function readPlaylist(url: string): Promise<{ title: string | null; items: NewImport[] }> {
    const r = await run(d.ytdlpBin, ["--ignore-config", "--flat-playlist", "--js-runtimes", "node", "-J", "--", url], { timeoutMs: META_TIMEOUT_MS });
    if (r.code !== 0) throw new Error(whyFailed(r, "yt-dlp"));
    let out: { title?: unknown; entries?: Record<string, unknown>[] };
    try { out = JSON.parse(r.stdout); } catch { throw new Error("yt-dlp: svarte ikke med JSON"); }
    const items = (out.entries ?? []).filter((e) => typeof e.id === "string" && YT_ID.test(e.id as string)).slice(0, PLAYLIST_MAX).map((e) => ({
      youtubeId: e.id as string, url: watchUrl(e.id as string),
      title: typeof e.title === "string" ? e.title.slice(0, 300) : null,
      channel: typeof e.channel === "string" ? e.channel.slice(0, 200) : typeof e.uploader === "string" ? e.uploader.slice(0, 200) : null,
      durationS: typeof e.duration === "number" ? Math.round(e.duration) : null,
    }));
    return { title: typeof out.title === "string" ? out.title.slice(0, 200) : null, items };
  }

  /* ── followed playlists ──────────────────────────────────────────── */

  const followed = (): Followed[] => {
    const v = settings(d.db)[FOLLOW_KEY];
    return Array.isArray(v) ? (v as Followed[]).filter((f) => f && typeof f.listId === "string") : [];
  };
  const saveFollowed = (list: Followed[]) => setSettings(d.db, { [FOLLOW_KEY]: list });
  let followTimer: NodeJS.Timeout | null = null;
  let findTimer: NodeJS.Timeout | null = null;
  let checking: Promise<void> | null = null;

  /** Queue what is new on one playlist: not imported before, not turned down. */
  function queueNew(items: NewImport[]): number {
    const skip = skippedIds(d.db);
    const { added } = enqueue(d.db, items.filter((i) => !skip.has(i.youtubeId)));
    if (added.length) void kick();
    return added.length;
  }

  /** Look at every followed playlist now. One check at a time. */
  function checkFollowed(): Promise<void> {
    if (checking) return checking;
    checking = (async () => {
      for (const f of followed()) {
        if (stopped) return;
        let patch: Partial<Followed>;
        try {
          const pl = await readPlaylist(f.url);
          const n = queueNew(pl.items);
          if (n) log(`${n} new from followed playlist ${f.listId}`);
          patch = { title: pl.title ?? f.title, count: pl.items.length, error: null, checkedAt: new Date().toISOString() };
        } catch (e) {
          patch = { error: (e as Error).message.slice(0, 300), checkedAt: new Date().toISOString() };
        }
        // Read again: the parent may have unfollowed it while this ran.
        saveFollowed(followed().map((x) => (x.listId === f.listId ? { ...x, ...patch } : x)));
      }
    })().catch((e) => say.fault(`followed playlists: ${(e as Error).message}`)).finally(() => { checking = null; });
    return checking;
  }

  /** The path, if it is a file inside VIDEO_DIR; else null. */
  function safeInFolder(p: string): string | null {
    try {
      const real = realpathSync(p), root = realpathSync(d.videoDir);
      return real.startsWith(root + sep) ? real : null;
    } catch { return null; }
  }

  /** The folder's own file for a video, or null; never anything outside VIDEO_DIR. */
  function fileOf(jfId: string): { path: string; row: VideoImport | null } | null {
    const row = byJellyfinId(d.db, jfId);
    const it = d.library.item(jfId);
    const candidate = row?.filePath && existsSync(row.filePath) ? row.filePath : it?.path ? findInDir(d.videoDir, basename(it.path)) : null;
    if (!candidate) return row ? { path: "", row } : null;
    let real: string, root: string;
    try { real = realpathSync(candidate); root = realpathSync(d.videoDir); } catch { return { path: "", row }; }
    if (!real.startsWith(root + sep)) return { path: "", row };
    return { path: real, row };
  }

  return {
    parseLinks,
    /**
     * Queue what was pasted. Playlists are expanded first (one yt-dlp call each). Starts the worker.
     */
    async add(text: string): Promise<{ added: number; existing: VideoImport[]; bad: string[]; errors: string[] }> {
      const links = parseLinks(text);
      const items: NewImport[] = [...links.videos];
      const errors: string[] = [];
      for (const pl of links.playlists) {
        try { items.push(...await expandPlaylist(pl)); } catch (e) { errors.push(`${pl}: ${(e as Error).message}`); }
      }
      // A link pasted by hand is the parent asking for it: it overrides an earlier "Avvis".
      unskipIds(d.db, links.videos.map((v) => v.youtubeId));
      const { added, existing } = enqueue(d.db, items);
      if (added.length) void kick();
      return { added: added.length, existing, bad: links.bad, errors };
    },
    /**
     * Follow an unlisted (or public) YouTube playlist: read it now, queue what is on it, and look
     * again every hour. A private playlist cannot be read without an account, and says so.
     */
    async follow(text: string): Promise<Followed> {
      const url = parseLinks(text).playlists[0];
      if (!url) throw new Error("Lim inn en lenke til en YouTube-spilleliste (youtube.com/playlist?list=…).");
      const listId = new URL(url).searchParams.get("list")!;
      if (followed().some((f) => f.listId === listId)) throw new Error("Den spillelisten følges allerede.");
      if (followed().length >= FOLLOW_MAX) throw new Error(`Høyst ${FOLLOW_MAX} spillelister.`);
      let pl: { title: string | null; items: NewImport[] };
      try { pl = await readPlaylist(url); } catch (e) {
        const m = (e as Error).message;
        throw new Error(/private|sign in|log in|does not exist|unavailable/i.test(m)
          ? "YouTube viser ikke spillelisten uten innlogging. Sett den til «Ikke oppført» (Unlisted), ikke «Privat»."
          : m);
      }
      const f: Followed = { listId, url, title: pl.title, addedAt: new Date().toISOString(), checkedAt: new Date().toISOString(), count: pl.items.length, error: null };
      saveFollowed([...followed(), f]);
      queueNew(pl.items);
      return f;
    },
    unfollow(listId: string): boolean {
      const before = followed();
      const after = before.filter((f) => f.listId !== listId);
      if (after.length === before.length) return false;
      saveFollowed(after);
      return true;
    },
    followed,
    checkFollowed,
    /**
     * The parent approved it, having seen its frames: onto his list, with the record and picture
     * chosen (undefined leaves the server's match and YouTube's thumbnail).
     */
    async approve(id: number, choice: { recordUri?: string | null; picture?: number | null } = {}): Promise<void> {
      const row = importById(d.db, id);
      if (!row || row.state !== "til_godkjenning" || !row.jellyfinId) throw new Error("not waiting for approval");
      setChoice(d.db, row.jellyfinId, choice);
      if (!d.library.has(row.jellyfinId)) await d.jellyfin.addToPlaylist([row.jellyfinId]);
      updateImport(d.db, id, { state: "på_lista", error: null });
      await d.library.sync();
      log(`${row.youtubeId} approved, on the list`);
    },
    /** "Avvis": he never sees it. The file, its NFO, poster and frames go; it may be imported again. */
    async reject(id: number): Promise<{ deleted: string[] }> {
      const row = importById(d.db, id);
      if (!row || row.state !== "til_godkjenning") throw new Error("not waiting for approval");
      const deleted: string[] = [];
      const path = row.filePath ? safeInFolder(row.filePath) : null;
      if (path) {
        const stem = path.slice(0, -extname(path).length);
        for (const p of [path, `${stem}.nfo`, `${stem}-poster.jpg`, `${stem}.jpg`]) {
          if (existsSync(p)) { rmSync(p, { force: true }); deleted.push(basename(p)); }
        }
      }
      rmSync(assetsDir(d.cacheDir, importKey(row.youtubeId)), { recursive: true, force: true });
      if (row.jellyfinId) forgetChoice(d.db, row.jellyfinId);
      forgetImport(d.db, id);
      skipId(d.db, row.youtubeId);
      return { deleted };
    },
    retry(id: number): boolean {
      const ok = retryImport(d.db, id);
      if (ok) void kick();
      return ok;
    },
    list: () => imports(d.db),
    /** "Fjern fra lista": out of the playlist; the file stays. */
    async removeFromList(jfId: string): Promise<void> {
      const it = d.library.item(jfId);
      if (!it?.entryId) throw new Error("not in the playlist");
      await d.jellyfin.removeFromPlaylist([it.entryId]);
      const row = byJellyfinId(d.db, jfId);
      if (row) updateImport(d.db, row.id, { state: "i_jellyfin" });
      await d.library.sync();
    },
    /** "Slett fila": out of the playlist, and the video, its .nfo and its poster deleted from the folder. */
    async deleteFile(jfId: string): Promise<{ deleted: string[] }> {
      const it = d.library.item(jfId);
      const f = fileOf(jfId);
      if (!it && !f) throw new Error("not found");
      if (it?.entryId) await d.jellyfin.removeFromPlaylist([it.entryId]);
      const deleted: string[] = [];
      if (f?.path) {
        const stem = f.path.slice(0, -extname(f.path).length);
        for (const p of [f.path, `${stem}.nfo`, `${stem}-poster.jpg`, `${stem}.jpg`]) {
          if (existsSync(p)) { rmSync(p, { force: true }); deleted.push(basename(p)); }
        }
      }
      d.library.dropConverted(jfId);
      forgetChoice(d.db, jfId);
      if (f?.row) {
        rmSync(assetsDir(d.cacheDir, importKey(f.row.youtubeId)), { recursive: true, force: true });
        forgetImport(d.db, f.row.id);
        skipId(d.db, f.row.youtubeId);
      }
      await d.library.sync();
      return { deleted };
    },
    /** `yt-dlp --version`, asked once. null when it will not run. */
    async version(): Promise<string | null> {
      if (version !== undefined) return version;
      const r = await run(d.ytdlpBin, ["--version"], { timeoutMs: 20_000 });
      version = r.code === 0 ? r.stdout.trim().split("\n")[0].slice(0, 40) || null : null;
      return version;
    },
    lastFailure(): { at: string; message: string } | null {
      return (settings(d.db)[FAIL_KEY] as { at: string; message: string } | undefined) ?? null;
    },
    busy: () => loop !== null,
    kick,
    start(): void {
      stopped = false;
      // 0.9.48 failed an import Jellyfin had not found in 10 minutes; those files are there: wait again.
      try {
        const stale = imports(d.db).filter((r) => r.state === "feilet" && !r.jellyfinId && r.filePath && existsSync(r.filePath)
          && /^Jellyfin fant ikke fila/.test(r.error ?? ""));
        for (const r of stale) updateImport(d.db, r.id, { state: "i_jellyfin", error: null });
      } catch (e) { say.fault(`the queue: ${(e as Error).message}`); }
      void resume();
      void checkFollowed();
      void findPending();
      followTimer = setInterval(() => void checkFollowed(), FOLLOW_EVERY_MS);
      followTimer.unref();
      findTimer = setInterval(() => void findPending(), findEvery);
      findTimer.unref();
    },
    stop(): void {
      stopped = true;
      for (const t of [followTimer, findTimer]) if (t) clearInterval(t);
      followTimer = null; findTimer = null;
    },
    /** Ask Jellyfin now for every video it has not found yet ("Sjekk Jellyfin"). */
    findPending,
    idle: async () => { while (loop) await loop; },
  };
}
