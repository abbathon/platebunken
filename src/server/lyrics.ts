/**
 * Lyrics in her now-playing view (docs/plans/2026-11-29-studio-and-sibling.md §7a), from Music
 * Assistant's LRCLIB metadata provider.
 *
 * Facts this rests on (music-assistant/server and /models, checked 2026-11-30):
 *   - A track's lyrics are `metadata.lrc_lyrics` (synced, LRC) or `metadata.lyrics` (plain).
 *     LRCLIB fills one or the other, never both.
 *   - The queue's current item carries the library track, so stored lyrics often arrive with
 *     the queue and cost nothing to read.
 *   - Otherwise `metadata/get_track_lyrics` takes the whole Track and answers
 *     [lyrics, lrc_lyrics]; for a library track it also stores them.
 *   - LRCLIB's public API allows one request in thirty seconds. Every answer is kept here,
 *     an empty one too, so a song with no lyrics is not asked about on every poll.
 *
 * Lyrics are served to her page and nowhere else: never logged, never stored by us, never in
 * the repo.
 */
import type { MassClient } from "../ma/client.ts";
import type { Track } from "../ma/types.ts";

export interface LyricLine { t: number | null; text: string }
export interface Lyrics { synced: boolean; lines: LyricLine[] }
export interface WireLyrics extends Lyrics { uri: string }

const STAMP = /\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g;
const TAG = /^\s*\[[a-z#]+:[^\]]*\]\s*$/i;

/** LRC or plain text to lines; null when there are none. */
export function parseLyrics(raw: string | null | undefined): Lyrics | null {
  const text = (raw ?? "").replace(/\r/g, "");
  if (!text.trim()) return null;
  const rows = text.split("\n");
  if (rows.some((r) => /^\s*\[\d{1,3}:\d{1,2}/.test(r))) {
    const lines: LyricLine[] = [];
    for (const row of rows) {
      if (TAG.test(row)) continue;
      const stamps = [...row.matchAll(STAMP)];
      const words = row.replace(STAMP, "").trim();
      if (!stamps.length || !words) continue;
      for (const s of stamps) lines.push({ t: Math.round((Number(s[1]) * 60 + Number(s[2])) * 100) / 100, text: words });
    }
    lines.sort((a, b) => a.t! - b.t!);
    return lines.length ? { synced: true, lines } : null;
  }
  const lines: LyricLine[] = [];
  for (const row of rows) {
    const words = row.trim();
    if (words) lines.push({ t: null, text: words });
    else if (lines.length && lines[lines.length - 1].text !== "") lines.push({ t: null, text: "" });
  }
  while (lines.length && lines[lines.length - 1].text === "") lines.pop();
  return lines.length ? { synced: false, lines } : null;
}

function fromMetadata(track: Track): Lyrics | null {
  const m = (track.metadata ?? {}) as { lrc_lyrics?: string | null; lyrics?: string | null };
  return parseLyrics(m.lrc_lyrics) ?? parseLyrics(m.lyrics);
}

/** How long an answer is kept. An empty one is asked again after this; a song rarely changes. */
const KEEP_MS = 30 * 60_000;
/**
 * How long a failed ask is kept: a minute, not half an hour. A Music Assistant restart or an
 * LRCLIB hiccup is not "this song has no words", and she replays a song to sing it. Still long
 * enough that LRCLIB's one request in thirty seconds is never hammered by the poll.
 */
const FAILED_MS = 60_000;
const MAX_KEPT = 200;

export interface LyricsOptions { now?: () => number; log?: (m: string) => void }

export function createLyrics(opts: LyricsOptions = {}) {
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((m: string) => console.error(`[lyrics] ${m}`));
  const kept = new Map<string, { at: number; keep: number; l: Lyrics | null }>();
  const asking = new Map<string, Promise<Lyrics | null>>();

  async function ask(ma: Pick<MassClient, "command">, track: Track): Promise<Lyrics | null> {
    let l: Lyrics | null = null, keep = KEEP_MS;
    try {
      const out = await ma.command<[string | null, string | null] | null>("metadata/get_track_lyrics", { track });
      l = Array.isArray(out) ? (parseLyrics(out[1]) ?? parseLyrics(out[0])) : null;
    } catch (e) {
      log((e as Error).message);
      keep = FAILED_MS;
    }
    kept.set(track.uri, { at: now(), keep, l });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    return l;
  }

  return {
    async forTrack(ma: Pick<MassClient, "command">, track: Track): Promise<WireLyrics | null> {
      let l = fromMetadata(track);
      if (!l) {
        const k = kept.get(track.uri);
        if (k && now() - k.at < k.keep) l = k.l;
        else {
          let p = asking.get(track.uri);
          if (!p) {
            p = ask(ma, track).finally(() => asking.delete(track.uri));
            asking.set(track.uri, p);
          }
          l = await p;
        }
      }
      return l ? { uri: track.uri, ...l } : null;
    },
  };
}
