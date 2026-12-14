/**
 * The pictures from inside a music video: frames, and a short silent preview clip.
 *
 * His video room previews the tile his frame is on, the way YouTube does on hover: the clip plays,
 * silent, in a loop (owner, 2026-12-14). /admin shows the frames before a video reaches his list,
 * so the parent can see what is in it, and can pick one as the tile's picture instead of the
 * YouTube thumbnail.
 *
 *   frames   FRAME_COUNT stills, 480x270, evenly from 5 % to 95 % in: f00.jpg … f09.jpg
 *   preview  PREVIEW_SECONDS from PREVIEW_AT in, 480x270, H.264, no sound: preview.mp4
 *   ok.json  written last: { frames, preview }. Without it the set is not done.
 *
 * One folder per video under VIDEO_CACHE_DIR/assets, named by a key: `yt_<YouTube id>` for a video
 * imported from YouTube (made from the downloaded file, before Jellyfin knows it), `jf_<Jellyfin id>` for a video
 * placed in the folder by hand (made when the library first sees it). Every ffmpeg call is an
 * argument array with a timeout (proc.ts); a seek before -i keeps each still to a moment's work.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { whyFailed, type RunProc } from "./proc.ts";

export const FRAME_COUNT = 10;
export const PREVIEW_SECONDS = 3;
/** Where the clip starts, as a share of the video: past the intro, often near a chorus. */
export const PREVIEW_AT = 0.35;
export const W = 480, H = 270;
export const FRAME_TIMEOUT_MS = 60_000;
export const PREVIEW_TIMEOUT_MS = 3 * 60_000;

export interface Assets { frames: number; preview: boolean }

const KEY = /^(yt|jf)_[A-Za-z0-9_-]{1,64}$/;
export const isAssetKey = (k: string) => KEY.test(k);
export const importKey = (youtubeId: string) => `yt_${youtubeId}`;
export const itemKey = (jellyfinId: string) => `jf_${jellyfinId.replace(/[^A-Za-z0-9]/g, "")}`;

export const assetsDir = (cacheDir: string, key: string) => join(cacheDir, "assets", key);
export const frameName = (i: number) => `f${String(i).padStart(2, "0")}.jpg`;

/** The moments the frames are taken at, in seconds: FRAME_COUNT of them, 5 % to 95 % in. */
export function frameTimes(durationSec: number, n = FRAME_COUNT): number[] {
  const d = Math.max(1, durationSec);
  return Array.from({ length: n }, (_, i) => Math.round(d * (0.05 + (0.9 * i) / Math.max(1, n - 1)) * 100) / 100);
}

/** Fill 480x270 and crop the overflow: letterboxed or not, the tile is filled. */
const FIT = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
const head = (auth: string | null) => [
  "-hide_banner", "-nostdin", "-loglevel", "error", "-y",
  ...(auth ? ["-headers", `Authorization: ${auth}\r\n`] : []),
];

export function frameArgs(input: string, atSec: number, out: string, auth: string | null = null): string[] {
  return [...head(auth), "-ss", String(atSec), "-i", input, "-frames:v", "1", "-vf", FIT, "-q:v", "4", "-f", "image2", out];
}

export function previewArgs(input: string, atSec: number, out: string, auth: string | null = null): string[] {
  return [
    ...head(auth), "-ss", String(atSec), "-t", String(PREVIEW_SECONDS), "-i", input, "-an",
    "-vf", `${FIT},fps=25`, "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p",
    "-preset", "veryfast", "-crf", "30", "-movflags", "+faststart", "-f", "mp4", out,
  ];
}

/** The set in a folder, or null when it is not done (no ok.json). */
export function readAssets(dir: string): Assets | null {
  try {
    const a = JSON.parse(readFileSync(join(dir, "ok.json"), "utf8")) as Partial<Assets>;
    return { frames: Number.isInteger(a.frames) ? Number(a.frames) : 0, preview: a.preview === true };
  } catch { return null; }
}

export interface MakeAssets {
  run: RunProc;
  ffmpegBin: string;
  /** A local file, or a URL with its Authorization header. */
  input: string;
  auth?: string | null;
  durationSec: number;
  dir: string;
}

/**
 * Make the set. A still that fails is skipped (the rest still help); no stills at all is an error.
 * A failed clip is not: the room falls back to the stills. Resolves with what was made.
 */
export async function makeAssets(m: MakeAssets): Promise<Assets> {
  rmSync(m.dir, { recursive: true, force: true });
  mkdirSync(m.dir, { recursive: true });
  const ok = (p: string) => existsSync(p) && statSync(p).size > 0;
  let frames = 0, lastError = "";
  for (const t of frameTimes(m.durationSec)) {
    const out = join(m.dir, frameName(frames));
    const r = await m.run(m.ffmpegBin, frameArgs(m.input, t, out, m.auth ?? null), { timeoutMs: FRAME_TIMEOUT_MS, maxStdout: 16 * 1024 });
    if (r.code === 0 && ok(out)) frames++;
    else { rmSync(out, { force: true }); lastError = whyFailed(r, "ffmpeg"); }
  }
  if (!frames) {
    rmSync(m.dir, { recursive: true, force: true });
    throw new Error(lastError || "ffmpeg: ingen bilder");
  }
  const clip = join(m.dir, "preview.mp4");
  const r = await m.run(m.ffmpegBin, previewArgs(m.input, Math.round(m.durationSec * PREVIEW_AT), clip, m.auth ?? null),
    { timeoutMs: PREVIEW_TIMEOUT_MS, maxStdout: 16 * 1024 });
  const preview = r.code === 0 && ok(clip);
  if (!preview) rmSync(clip, { force: true });
  const a: Assets = { frames, preview };
  writeFileSync(join(m.dir, "ok.json"), JSON.stringify(a));
  return a;
}

/** Folders whose key is not in `keep` are removed: the disk is small. */
export function pruneAssets(cacheDir: string, keep: ReadonlySet<string>): void {
  const root = join(cacheDir, "assets");
  let names: string[] = [];
  try { names = readdirSync(root); } catch { return; }
  for (const n of names) if (!keep.has(n)) rmSync(join(root, n), { recursive: true, force: true });
}
