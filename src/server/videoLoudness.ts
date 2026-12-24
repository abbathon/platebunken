/**
 * How loud a music video is, so that it plays as loud as his records do.
 *
 * Music Assistant brings every record to one loudness before it reaches the speaker. A video goes
 * from its file straight to the page's <video>, as loud as it was mastered, and most music videos
 * are mastered well above that (kiosk-1, Christmas Eve, 2026: his videos far louder than his
 * records). So each one is measured once, by the ffmpeg that is here already (EBU R128 integrated
 * loudness, the measure Music Assistant uses), and the page turns it by the difference:
 *
 *   louder than TARGET_LUFS    down by all of it
 *   quieter                    up, by MAX_RAISE_DB at most. The page adds this only where the
 *                              volume he chose leaves room: never past what his ceiling allows
 *                              (src/ui/src/videoRoom.ts, `playerVolume`)
 *   not measured, or silent    as if it were loud (ASSUMED_LUFS): too quiet for a minute is
 *                              better than too loud for a second
 *
 * What was measured, not the gain, is kept: `loudness.json` beside the video's frames
 * (videoAssets.ts), so it goes when they go, and a new target needs no new measuring.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { whyFailed, type RunProc } from "./proc.ts";

/**
 * The loudness Music Assistant brings a record to: the default of its setting "Target level for
 * volume normalization (LUFS)" (Settings → Players → Playback, advanced). -14 since 2.10, -17 up
 * to 2.9: CONF_ENTRY_VOLUME_NORMALIZATION_TARGET in music_assistant/constants.py of
 * music-assistant/server, read at tags 2.5.0 to 2.11.2 on 2026-12-24. If that setting is changed
 * in Music Assistant, change this with it: nothing here reads it.
 */
export const TARGET_LUFS = -14;
/** A quiet video is raised by this much at most: beyond it, the noise in it comes up too. */
export const MAX_RAISE_DB = 6;
/** What a video nobody has measured is taken to be: about as loud as pop is mastered. */
export const ASSUMED_LUFS = -9;
/** At or below this a measurement is of silence, or next to it (Music Assistant's own limit). */
export const SILENT_LUFS = -50;
/** Reading the sound alone takes seconds; this is for a NAS that has stopped answering. */
export const LOUDNESS_TIMEOUT_MS = 5 * 60_000;

/** The gain for a video of this loudness, as a factor: 1 leaves it, 0.5 is 6 dB down. */
export function gainFor(lufs: number | null): number {
  const heard = lufs !== null && Number.isFinite(lufs) && lufs > SILENT_LUFS ? lufs : ASSUMED_LUFS;
  const db = Math.min(MAX_RAISE_DB, TARGET_LUFS - heard);
  return Math.round(Math.pow(10, db / 20) * 10_000) / 10_000;
}

/** Only the first sound track, only decoded: no picture, nothing written. */
export function loudnessArgs(input: string, auth: string | null = null): string[] {
  return [
    // Not "-loglevel error": the measurement is a log line. No line per 100 ms, only the summary.
    "-hide_banner", "-nostdin", "-nostats",
    ...(auth ? ["-headers", `Authorization: ${auth}\r\n`] : []),
    "-i", input, "-map", "0:a:0", "-af", "ebur128=framelog=quiet", "-f", "null", "-",
  ];
}

/**
 * The integrated loudness in ffmpeg's log, in LUFS, or null when there is none. Read from the last
 * summary, which ends the log. Silence is -70 there (or "-inf" or "nan"), and is given as -70.
 */
export function parseLoudness(log: string): number | null {
  const at = log.lastIndexOf("Integrated loudness:");
  if (at < 0) return null;
  const m = /^Integrated loudness:\s*I:\s*(-?\d+(?:\.\d+)?|-?inf|-?nan)\s*LUFS/i.exec(log.slice(at));
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : -70;
}

const file = (dir: string) => join(dir, "loudness.json");

/** What was measured for the video whose folder this is, or null when it has not been. */
export function readLoudness(dir: string): number | null {
  try {
    const { lufs } = JSON.parse(readFileSync(file(dir), "utf8")) as { lufs?: unknown };
    return typeof lufs === "number" && Number.isFinite(lufs) ? lufs : null;
  } catch { return null; }
}

export interface MeasureLoudness {
  run: RunProc;
  ffmpegBin: string;
  /** A local file, or a URL with its Authorization header. */
  input: string;
  auth?: string | null;
  /** The video's folder (videoAssets.ts), made if it is not there. */
  dir: string;
}

/** Measure it, keep it, and give it back. Throws with the reason, and keeps nothing, when that fails. */
export async function measureLoudness(m: MeasureLoudness): Promise<number> {
  const r = await m.run(m.ffmpegBin, loudnessArgs(m.input, m.auth ?? null), { timeoutMs: LOUDNESS_TIMEOUT_MS, maxStdout: 16 * 1024, lowPriority: true });
  if (r.code !== 0) throw new Error(whyFailed(r, "ffmpeg"));
  // A file or a stream that breaks off half way still ends with exit 0 and a summary of what was
  // read: of nothing, that is -70. Neither is kept, or one bad moment on the NAS would stay.
  // (The image's musl says "I/O error" where macOS and glibc say "Input/output error".)
  if (/\bI\/O error|Input\/output error/i.test(r.stderr)) throw new Error("ffmpeg: lesingen ble avbrutt");
  const lufs = parseLoudness(r.stderr);
  if (lufs === null) throw new Error("ffmpeg: ingen lydmåling");
  if (lufs <= SILENT_LUFS) throw new Error(`ffmpeg: ingen lyd å måle (${lufs} LUFS)`);
  mkdirSync(m.dir, { recursive: true });
  writeFileSync(file(m.dir), JSON.stringify({ lufs }));
  return lufs;
}
