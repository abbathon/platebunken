/**
 * Music videos suggested from his records (owner, 2026-12-14: "suggest videos based on his records").
 *
 * The songs he plays most (the play log, as his billboard counts them) are looked up on YouTube,
 * one search each, and the best official-looking video for each is offered to the parent in
 * /admin → Videoer. Nothing is downloaded here: "Hent" goes through the import, and then the
 * parent's approval, like a pasted link, and "Ikke denne" hides a suggestion for good.
 *
 *   - Seeds: his most-played tracks, one per song; when that gives few, the artists of his
 *     most-played records ("<artist> official music video").
 *   - Search: `yt-dlp --flat-playlist -J ytsearch5:<artist> <song> official music video`, an
 *     argument array as everywhere (proc.ts); metadata only.
 *   - Pick: between 1 and 15 minutes; the song's title and the artist's name in the video's title
 *     or channel; "official" counts for it; live, lyric, cover, reaction, karaoke and lessons count
 *     against it unless the song itself is one. Already imported or hidden videos are skipped.
 *
 * Runs on the parent's "Finn forslag", in the background, one search at a time; the result is
 * kept (setting `videoSuggestions`) so /admin shows it at once next time.
 */
import type { DatabaseSync } from "node:sqlite";
import { setSettings, settings } from "../store/crate.ts";
import { topAlbums, topTracks } from "../store/stats.ts";
import { byYoutubeId, skipId, skippedIds } from "../store/videoImport.ts";
import { runProc, whyFailed, type RunProc } from "./proc.ts";
import { norm, songTitle } from "./videoRecords.ts";

export const MAX_SEEDS = 24;
export const SEARCH_TIMEOUT_MS = 60_000;
const KEY = "videoSuggestions";
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

export interface Suggestion {
  youtubeId: string;
  url: string;
  title: string;
  channel: string;
  durationS: number | null;
  thumbnail: string;
  /** Why: the song of his it was found for, and how often he played it. */
  artist: string;
  song: string | null;
  albumUri: string;
  plays: number;
}

export interface Seed { artist: string; song: string | null; albumUri: string; plays: number }
interface Kept { at: string | null; items: Suggestion[]; error: string | null }

/** His most-played songs, one per song, then his most-played records' artists. */
export function seeds(db: DatabaseSync, profileId: string, max = MAX_SEEDS): Seed[] {
  const out: Seed[] = [];
  const seen = new Set<string>();
  for (const t of topTracks(db, profileId, null, max * 3)) {
    const k = `${norm(t.artist)}|${songTitle(t.title)}`;
    if (seen.has(k) || !songTitle(t.title)) continue;
    seen.add(k);
    out.push({ artist: t.artist, song: t.title, albumUri: t.uri, plays: t.plays });
    if (out.length >= max) return out;
  }
  const artists = new Set(out.map((s) => norm(s.artist)));
  for (const a of topAlbums(db, profileId, null, max * 2)) {
    if (out.length >= max) break;
    if (artists.has(norm(a.artist))) continue;
    artists.add(norm(a.artist));
    out.push({ artist: a.artist, song: null, albumUri: a.uri, plays: a.plays });
  }
  return out;
}

export const query = (s: Seed) => `${s.artist} ${s.song ? songTitle(s.song) : ""} official music video`.replace(/\s+/g, " ").trim();

const BAD = /\b(live|lyrics?|cover|reaction|karaoke|lesson|tutorial|guitar|drum|bass|playthrough|full album|8d|slowed|reverb|instrumental|remix|audio|visuali[sz]er)\b/;

/** How well a search hit fits the seed; under 4 is not offered. */
export function score(s: Seed, e: { title: string; channel: string; durationS: number | null }): number {
  if (e.durationS === null || e.durationS < 60 || e.durationS > 15 * 60) return -99;
  const title = norm(e.title), channel = norm(e.channel);
  const artist = norm(s.artist), artistTight = artist.replace(/ /g, "");
  const has = (hay: string, needle: string) => !!needle && (` ${hay} `.includes(` ${needle} `) || hay.replace(/ /g, "").includes(needle.replace(/ /g, "")));
  let n = 0;
  if (s.song && has(title, songTitle(s.song))) n += 3;
  if (has(title, artist) || channel.replace(/ /g, "").includes(artistTight)) n += 2;
  if (/\b(official|offisiell)\b/.test(title)) n += 2;
  if (/vevo$/.test(channel.replace(/ /g, "")) || channel.replace(/ /g, "").includes(artistTight)) n += 1;
  const songWords = norm(s.song ?? "");
  const bad = title.match(BAD);
  if (bad && !songWords.includes(bad[0])) n -= 4;
  if (!s.song && !/\b(official|offisiell)\b/.test(title)) n -= 2;
  // A picture with the song under it is not a music video: YouTube's automatic "- Topic" channels
  // never have one, and a title that does not say "video" seldom is one (owner, 2026-12-14).
  if (/ topic$/.test(channel)) n -= 6;
  if (!/\b(video|musikkvideo|videoklipp|mv)\b/.test(title)) n -= 3;
  return n;
}

export interface SuggesterDeps {
  db: DatabaseSync;
  profileId: string;
  ytdlpBin: string;
  run?: RunProc;
  log?: (m: string) => void;
}

export type VideoSuggester = ReturnType<typeof createVideoSuggester>;

export function createVideoSuggester(d: SuggesterDeps) {
  const run = d.run ?? runProc;
  const log = d.log ?? ((m: string) => console.log(`[video-suggest] ${m}`));
  let running: Promise<void> | null = null;
  let progress = { done: 0, of: 0 };

  const kept = (): Kept => {
    const k = settings(d.db)[KEY] as Kept | undefined;
    return k && Array.isArray(k.items) ? k : { at: null, items: [], error: null };
  };
  const skipped = (): Set<string> => skippedIds(d.db);
  /** Already fetched, waiting, or hidden by the parent: not offered. */
  const taken = (id: string) => skipped().has(id) || !!byYoutubeId(d.db, id);

  async function search(s: Seed): Promise<Suggestion | null> {
    const r = await run(d.ytdlpBin, ["--ignore-config", "--flat-playlist", "--js-runtimes", "node", "-J", "--", `ytsearch5:${query(s)}`],
      { timeoutMs: SEARCH_TIMEOUT_MS, maxStdout: 2 * 1024 * 1024 });
    if (r.code !== 0) throw new Error(whyFailed(r, "yt-dlp"));
    let out: { entries?: Record<string, unknown>[] };
    try { out = JSON.parse(r.stdout); } catch { throw new Error("yt-dlp: svarte ikke med JSON"); }
    let best: { e: Suggestion; n: number } | null = null;
    for (const e of out.entries ?? []) {
      const id = typeof e.id === "string" && YT_ID.test(e.id) ? e.id : null;
      if (!id || taken(id)) continue;
      const hit = {
        title: typeof e.title === "string" ? e.title.slice(0, 300) : "",
        channel: typeof e.channel === "string" ? e.channel.slice(0, 200) : typeof e.uploader === "string" ? e.uploader.slice(0, 200) : "",
        durationS: typeof e.duration === "number" ? Math.round(e.duration) : null,
      };
      const n = score(s, hit);
      if (n >= 4 && (!best || n > best.n)) {
        best = { n, e: {
          youtubeId: id, url: `https://www.youtube.com/watch?v=${id}`, ...hit,
          thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
          artist: s.artist, song: s.song, albumUri: s.albumUri, plays: s.plays,
        } };
      }
    }
    return best?.e ?? null;
  }

  function find(): Promise<void> {
    if (running) return running;
    running = (async () => {
      const list = seeds(d.db, d.profileId);
      progress = { done: 0, of: list.length };
      const items: Suggestion[] = [];
      const ids = new Set<string>();
      let error: string | null = null, failures = 0;
      for (const s of list) {
        try {
          const hit = await search(s);
          if (hit && !ids.has(hit.youtubeId)) { ids.add(hit.youtubeId); items.push(hit); }
        } catch (e) {
          failures++;
          error = (e as Error).message.slice(0, 300);
          log(`search for ${s.artist} failed: ${error}`);
          if (failures >= 3 && !items.length) break;   // yt-dlp is broken, not one search
        }
        progress.done++;
      }
      setSettings(d.db, { [KEY]: { at: new Date().toISOString(), items, error: items.length ? null : error } satisfies Kept });
      log(`${items.length} suggestions from ${list.length} songs`);
    })().finally(() => { running = null; });
    return running;
  }

  return {
    /** What /admin shows: the kept suggestions minus what has been fetched or hidden since. */
    status() {
      const k = kept();
      return { at: k.at, error: k.error, running: !!running, progress: running ? progress : null, items: k.items.filter((s) => !taken(s.youtubeId)) };
    },
    /** "Finn forslag": start (or join) a search. Resolves when it is done. */
    find,
    /** "Ikke denne": never offered again. */
    skip(youtubeId: string): boolean {
      if (!YT_ID.test(youtubeId)) return false;
      skipId(d.db, youtubeId);
      return true;
    },
    idle: async () => { while (running) await running; },
  };
}
