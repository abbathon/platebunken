/**
 * Our own chart playlists (0.9.44): each week, the songs most played on Apple Music in a country,
 * found in Qobuz through Music Assistant and kept in a playlist of our own in MA's library
 * (`library://playlist/<n>`). Her shop uses them like any playlist: Topplista, or a crate.
 *
 * Why Apple's list: the official charts give no feed a program may use (owner's choice,
 * 2026-12-12: build our own, ask no one). Apple publishes its "Top Songs" per country as open
 * JSON for websites, keyless, updated daily:
 *
 *   https://rss.marketingtools.apple.com/api/v2/<cc>/music/most-played/<n>/songs.json
 *   → feed.results[]: { artistName, name, contentAdvisoryRating?: "Explict" }  (sic)
 *
 * It is Apple Music's list, not VG-lista, and the playlists are named for what they are
 * ("Topp 50 Norge"). Fetched once a week per country, a few retries apart: the feed answers
 * 502 or not at all now and then (seen 2026-12-12).
 *
 * Music Assistant (2.10.15, checked live on 2026-12-12 with a playlist made and deleted):
 *   music/playlists/create_playlist { name }                       → the builtin provider, library://playlist/<id>
 *   music/playlists/add_playlist_tracks { db_playlist_id, uris }   → appended in the order given (a background task)
 *   music/playlists/remove_playlist_tracks { db_playlist_id, positions_to_remove }  positions count from 1
 *   music/playlists/playlist_tracks { item_id, provider_instance_id_or_domain: "library" }
 *
 * A song is matched by MA's track search on "artist title": the first hit whose title (without
 * "(feat. …)" and the like) and one of whose artists agree with Apple's. Korea's and Japan's lists
 * name songs in their own script (아일릿, 체포하겠어) where Qobuz mostly has Latin names (ILLIT,
 * "You're Under Arrest"): such songs are also looked up in Apple's US store, which names the same
 * song id in Latin letters (itunes.apple.com/lookup?id=…&country=us), and searched both ways.
 * Measured live 2026-12-12 before that: Norway 48/50, USA 50/50, Japan 20/50, Korea 9/50. A song not found is
 * left out and counted, so /admin can say "48 av 50 funnet". Nothing here throws at a caller.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { setSettings, settings } from "../store/crate.ts";
import { notThere } from "./albumLookup.ts";

type Client = Pick<MassClient, "command">;

export interface ChartList { cc: string; name: string }

/**
 * The lists, in the order /admin shows them. Owner, 2026-12-12: Norway, USA, UK, Denmark, Sweden,
 * and Asia; then, for "Verden rundt" (plan 2026-12-12-verden-rundt.md §2), the most known
 * countries whose list has enough clean songs to leave ten records after her filter. Italy,
 * Colombia and Hungary are thin and will hide some weeks (the room shows a country only while
 * it has ten). Struck by the owner: Russia, the UAE, Saudi Arabia, Israel. Left out for too few
 * clean songs: Greece, Chile, Argentina, Peru. Indonesia did not answer on 2026-12-12.
 */
export const CHART_LISTS: readonly ChartList[] = [
  { cc: "no", name: "Topp 50 Norge" },
  { cc: "us", name: "Topp 50 USA" },
  { cc: "gb", name: "Topp 50 UK" },
  { cc: "dk", name: "Topp 50 Danmark" },
  { cc: "se", name: "Topp 50 Sverige" },
  { cc: "kr", name: "Topp 50 Sør-Korea" },
  { cc: "jp", name: "Topp 50 Japan" },
  // The globe's first twenty (the prototype's), less the seven above.
  { cc: "mx", name: "Topp 50 Mexico" },
  { cc: "br", name: "Topp 50 Brasil" },
  { cc: "is", name: "Topp 50 Island" },
  { cc: "es", name: "Topp 50 Spania" },
  { cc: "fr", name: "Topp 50 Frankrike" },
  { cc: "ng", name: "Topp 50 Nigeria" },
  { cc: "de", name: "Topp 50 Tyskland" },
  { cc: "za", name: "Topp 50 Sør-Afrika" },
  { cc: "fi", name: "Topp 50 Finland" },
  { cc: "tr", name: "Topp 50 Tyrkia" },
  { cc: "in", name: "Topp 50 India" },
  { cc: "ph", name: "Topp 50 Filippinene" },
  { cc: "au", name: "Topp 50 Australia" },
  // Well known, with strong lists.
  { cc: "ca", name: "Topp 50 Canada" },
  { cc: "nl", name: "Topp 50 Nederland" },
  { cc: "pl", name: "Topp 50 Polen" },
  { cc: "pt", name: "Topp 50 Portugal" },
  { cc: "ie", name: "Topp 50 Irland" },
  { cc: "ch", name: "Topp 50 Sveits" },
  { cc: "at", name: "Topp 50 Østerrike" },
  { cc: "be", name: "Topp 50 Belgia" },
  { cc: "ua", name: "Topp 50 Ukraina" },
  { cc: "cn", name: "Topp 50 Kina" },
  { cc: "eg", name: "Topp 50 Egypt" },
  { cc: "ke", name: "Topp 50 Kenya" },
  { cc: "ma", name: "Topp 50 Marokko" },
  { cc: "nz", name: "Topp 50 New Zealand" },
  { cc: "th", name: "Topp 50 Thailand" },
  { cc: "vn", name: "Topp 50 Vietnam" },
  { cc: "cz", name: "Topp 50 Tsjekkia" },
  // Likely to hide some weeks: few clean songs.
  { cc: "it", name: "Topp 50 Italia" },
  { cc: "co", name: "Topp 50 Colombia" },
  { cc: "hu", name: "Topp 50 Ungarn" },
];

export const CHART_SONGS = 50;
/** A list is made again a week after it last was. */
export const CHART_EVERY_MS = 7 * 86_400_000;
/** After a failure, the next try comes an hour later. */
export const CHART_RETRY_MS = 3600_000;
const DAY_MS = 86_400_000;
const KEY = "chartLists";

export const feedUrl = (cc: string, n = CHART_SONGS) => `https://rss.marketingtools.apple.com/api/v2/${cc}/music/most-played/${n}/songs.json`;

export interface FeedSong { artist: string; title: string; explicit: boolean; id?: string }

/** How a list stands, kept in the `setting` table (no migration): its playlist, and the last run. */
export interface ChartState {
  playlistId: string | null;
  /** The last time it was made, ISO; null if never. */
  at: string | null;
  /** The last try, made or not. */
  triedAt: string | null;
  found: number;
  songs: number;
  /** Apple's songs not found in Qobuz the last time, "artist – title", at most 50. */
  missing: string[];
  error: string | null;
  /**
   * For a list never made: when it is first made, ISO (planFirstDates). Each list is then made
   * again a week after its own last time, so the lists stay spread over the week.
   */
  firstAt?: string | null;
  /**
   * Made by hand off its day (/admin "Lag på nytt"): when it is due again, ISO, on its old
   * weekday, so a list made by hand keeps its place in the week. Cleared when made on schedule.
   */
  nextAt?: string | null;
}

/** When a list made at `at` is next due: its own `nextAt`, else a week after it was made. */
const dueAt = (s: ChartState): number => (s.nextAt ? Date.parse(s.nextAt) : Date.parse(s.at!) + CHART_EVERY_MS);

export const emptyState = (): ChartState => ({ playlistId: null, at: null, triedAt: null, found: 0, songs: 0, missing: [], error: null, firstAt: null });

/**
 * A first day for each list that has neither been made nor been given one: the day of the
 * coming week (today = 0 … 6) with the fewest lists due on it, the earliest of those on a tie.
 * About forty lists at some 20 s each are then five or six a day instead of all at once.
 * Pure: the caller saves what it returns.
 */
export function planFirstDates(states: Readonly<Record<string, ChartState>>, ccs: readonly string[], now: number): Record<string, string> {
  const load = [0, 0, 0, 0, 0, 0, 0];
  const dayOf = (t: number) => Math.max(0, Math.min(6, Math.floor((t - now) / DAY_MS)));
  for (const cc of ccs) {
    const s = states[cc];
    if (s?.at) load[dayOf(dueAt(s))]++;
    else if (s?.firstAt) load[dayOf(Date.parse(s.firstAt))]++;
  }
  const out: Record<string, string> = {};
  for (const cc of ccs) {
    const s = states[cc];
    if (s?.at || s?.firstAt) continue;
    const d = load.indexOf(Math.min(...load));
    load[d]++;
    out[cc] = new Date(now + d * DAY_MS).toISOString();
  }
  return out;
}

export function chartStates(db: DatabaseSync): Record<string, ChartState> {
  const v = settings(db)[KEY];
  const out: Record<string, ChartState> = {};
  for (const l of CHART_LISTS) {
    const s = v && typeof v === "object" ? (v as Record<string, Partial<ChartState>>)[l.cc] : undefined;
    out[l.cc] = { ...emptyState(), ...(s && typeof s === "object" ? s : {}) };
  }
  return out;
}

function saveState(db: DatabaseSync, cc: string, s: ChartState): void {
  setSettings(db, { [KEY]: { ...chartStates(db), [cc]: s } });
}

/** The playlist's uri in MA, once it exists. */
export const chartUri = (s: ChartState) => (s.playlistId ? `library://playlist/${s.playlistId}` : null);

/** Apple's songs for a country, or null when the feed would not answer after a few tries. */
export async function fetchFeed(cc: string, get: typeof fetch = fetch, tries = 3, waitMs = 5000): Promise<FeedSong[] | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await get(feedUrl(cc), { signal: AbortSignal.timeout(40_000), headers: { accept: "application/json" } });
      if (r.ok) {
        const j = (await r.json()) as { feed?: { results?: { artistName?: unknown; name?: unknown; contentAdvisoryRating?: unknown; id?: unknown }[] } };
        const songs = (j.feed?.results ?? [])
          .filter((x) => typeof x.artistName === "string" && typeof x.name === "string")
          .map((x) => ({
            artist: x.artistName as string, title: x.name as string,
            explicit: typeof x.contentAdvisoryRating === "string" && /^expli/i.test(x.contentAdvisoryRating),
            ...(typeof x.id === "string" && /^\d+$/.test(x.id) ? { id: x.id } : {}),
          }));
        if (songs.length) return songs;
      }
    } catch { /* timed out or no answer: try again */ }
    if (i < tries - 1) await new Promise((r) => setTimeout(r, waitMs));
  }
  return null;
}

/** A name with letters outside the Latin alphabets (Hangul, kana, kanji, …). */
export const notLatin = (s: string) => /[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(s);

/**
 * The same songs as Apple's US store names them, by id, for those named in another script.
 * One lookup per 50 songs; a lookup that fails gives nothing (the song is still searched as it is).
 */
export async function latinNames(songs: readonly FeedSong[], get: typeof fetch = fetch): Promise<Map<string, { artist: string; title: string }>> {
  const ids = songs.filter((s) => s.id && (notLatin(s.artist) || notLatin(s.title))).map((s) => s.id!);
  const out = new Map<string, { artist: string; title: string }>();
  for (let i = 0; i < ids.length; i += 50) {
    try {
      const r = await get(`https://itunes.apple.com/lookup?id=${ids.slice(i, i + 50).join(",")}&country=us&lang=en_us`, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) continue;
      const j = (await r.json()) as { results?: { trackId?: unknown; artistName?: unknown; trackName?: unknown }[] };
      for (const x of j.results ?? []) {
        if (typeof x.artistName === "string" && typeof x.trackName === "string" && x.trackId !== undefined) out.set(String(x.trackId), { artist: x.artistName, title: x.trackName });
      }
    } catch { /* the songs are searched as Apple's list names them */ }
  }
  return out;
}

/** Lower case, accents and punctuation off, so "Wham!" is "wham" and "Beyoncé" is "beyonce". */
export const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A title without what versions add: "(feat. X)", "[Remix]", " - Single Version". */
export const bareTitle = (s: string) => fold(s.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s+-\s+.*$/, ""));

interface MaTrack { uri?: string; name?: string; artists?: { name?: string }[]; metadata?: { explicit?: boolean | null } }

/** MA's track that is Apple's song, or null. Title and an artist must agree; the explicit mark breaks a tie. */
export function pickTrack(song: FeedSong, tracks: readonly MaTrack[]): string | null {
  const title = bareTitle(song.title);
  const artist = fold(song.artist);
  const fits = tracks.filter((t) => {
    if (!t?.uri || !t.name) return false;
    const tt = bareTitle(t.name);
    if (!tt || !(tt === title || tt.startsWith(`${title} `) || title.startsWith(`${tt} `))) return false;
    return (t.artists ?? []).some((a) => { const n = fold(a.name ?? ""); return !!n && (artist.includes(n) || n.includes(artist)); });
  });
  const same = fits.find((t) => (t.metadata?.explicit ?? null) === null || !!t.metadata?.explicit === song.explicit);
  return (same ?? fits[0])?.uri ?? null;
}

/** Find each of Apple's songs in MA, in order, once each; by its Latin name first when it has one (`latin`). */
export async function matchSongs(client: Client, songs: readonly FeedSong[], latin: ReadonlyMap<string, { artist: string; title: string }> = new Map()): Promise<{ uris: string[]; missing: string[]; unasked: number }> {
  const uris: string[] = [], missing: string[] = [];
  /** Songs whose search failed: not found is an answer, this is none. */
  let unasked = 0;
  for (const s of songs) {
    let uri: string | null = null, failed = false;
    const alt = s.id ? latin.get(s.id) : undefined;
    for (const v of alt ? [{ ...s, ...alt }, s] : [s]) {
      try {
        const r = await client.command<{ tracks?: MaTrack[] }>("music/search", { search_query: `${v.artist} ${v.title}`, media_types: ["track"], limit: 8 });
        uri = pickTrack(v, r?.tracks ?? []);
      } catch { uri = null; failed = true; }
      if (uri) break;
    }
    if (!uri && failed) unasked++;
    if (uri && !uris.includes(uri)) uris.push(uri);
    else if (!uri) missing.push(`${s.artist} – ${s.title}`);
  }
  return { uris, missing, unasked };
}

/**
 * The playlist in MA, made if it is not there (or was deleted there). Its id. Only MA's own "not
 * found" is gone: after a timeout a second one was made, and her row stayed on the first.
 */
async function ensurePlaylist(client: Client, list: ChartList, id: string | null): Promise<string> {
  if (id) {
    try {
      const pl = await client.command<{ name?: string } | null>("music/item_by_uri", { uri: `library://playlist/${id}` });
      if (pl?.name) return id;
    } catch (e) { if (!notThere(e)) throw e; /* gone: make it again */ }
  }
  const made = await client.command<{ item_id?: string | number }>("music/playlists/create_playlist", { name: list.name });
  if (made?.item_id === undefined || made.item_id === null) throw new Error("MA made no playlist");
  return String(made.item_id);
}

/**
 * Put exactly these songs, in this order, in the playlist; nothing is done when they already are.
 * Emptied first and only then filled: MA does both in the background, and its add skips a song it
 * still sees in the playlist, so the add waits until the remove has really happened.
 */
async function fill(client: Client, id: string, uris: readonly string[], waitMs: number): Promise<void> {
  const read = async () => {
    const now = await client.command<{ uri?: string }[]>("music/playlists/playlist_tracks", { item_id: id, provider_instance_id_or_domain: "library" });
    return (Array.isArray(now) ? now : []).map((t) => t.uri ?? "");
  };
  const have = await read();
  if (have.length === uris.length && have.every((u, i) => u === uris[i])) return;
  if (have.length) {
    await client.command("music/playlists/remove_playlist_tracks", { db_playlist_id: id, positions_to_remove: have.map((_, i) => i + 1) });
    for (let i = 0; i < 20 && (await read()).length; i++) await new Promise((r) => setTimeout(r, waitMs));
    if ((await read()).length) throw new Error("MA did not empty the playlist");
  }
  if (uris.length) await client.command("music/playlists/add_playlist_tracks", { db_playlist_id: id, uris });
}

export interface ChartListsDeps {
  ma: () => Promise<Client | null>;
  get?: typeof fetch;
  clock?: () => number;
  log?: (m: string) => void;
  /** Between Apple's tries; the tests make it 0. */
  waitMs?: number;
  /** Between looks at a playlist MA is emptying; the tests make it 0. */
  pollMs?: number;
}

export function createChartLists(db: DatabaseSync, deps: ChartListsDeps) {
  const clock = deps.clock ?? Date.now;
  const log = deps.log ?? ((m: string) => console.log(`[charts] ${m}`));
  let running: Promise<void> | null = null;

  /**
   * Make one list. `byHand`: off its day, so its weekday is kept: when it was made before, it is
   * next due on that weekday again; when it has a first day still to come, on that day's weekday.
   */
  async function makeOne(client: Client, list: ChartList, byHand = false): Promise<void> {
    const was = chartStates(db)[list.cc];
    const now = clock();
    const t = new Date(now).toISOString();
    let nextAt: string | null = null;
    if (byHand) {
      let next = was.at ? dueAt(was) : was.firstAt ? Date.parse(was.firstAt) : NaN;
      while (Number.isFinite(next) && next <= now) next += CHART_EVERY_MS;
      if (Number.isFinite(next)) nextAt = new Date(next).toISOString();
    }
    try {
      const songs = await fetchFeed(list.cc, deps.get ?? fetch, 3, deps.waitMs ?? 5000);
      if (!songs) throw new Error("Apple's list did not answer");
      const { uris, missing, unasked } = await matchSongs(client, songs, await latinNames(songs, deps.get ?? fetch));
      if (!uris.length) throw new Error("no song was found in Qobuz");
      // Half of last time's songs gone, or a tenth never answered for, is a catalogue having a bad
      // hour: last week's list stands and the next try comes in an hour. After a day it is the truth.
      const thin = uris.length < was.found / 2 || unasked > songs.length / 10;
      if (thin && was.at && now < dueAt(was) + DAY_MS) throw new Error(`only ${uris.length} of ${songs.length} songs were found in Qobuz; the last list stands`);
      const id = await ensurePlaylist(client, list, was.playlistId);
      await fill(client, id, uris, deps.pollMs ?? 1000);
      saveState(db, list.cc, { playlistId: id, at: t, triedAt: t, found: uris.length, songs: songs.length, missing: missing.slice(0, 50), error: null, nextAt });
      log(`${list.name}: ${uris.length} of ${songs.length} found`);
    } catch (e) {
      saveState(db, list.cc, { ...was, triedAt: t, error: (e as Error).message });
      log(`${list.name}: ${(e as Error).message}`);
    }
  }

  const due = (s: ChartState) => {
    const now = clock();
    if (s.triedAt && s.error && now - Date.parse(s.triedAt) < CHART_RETRY_MS) return false;
    if (!s.at) return !s.firstAt || now >= Date.parse(s.firstAt);
    return now >= dueAt(s);
  };

  /** New lists get their first day before anything is made (only on the weekly tick). */
  function plan(): void {
    const states = chartStates(db);
    const first = planFirstDates(states, CHART_LISTS.map((l) => l.cc), clock());
    if (!Object.keys(first).length) return;
    const next = { ...states };
    for (const [cc, at] of Object.entries(first)) next[cc] = { ...next[cc], firstAt: at };
    setSettings(db, { [KEY]: next });
  }

  /** Make the lists that are due (or the named ones, now), one after another. One run at a time. */
  async function run(only?: readonly string[]): Promise<void> {
    // A list asked for by hand while a run is going is made right after it, not dropped.
    if (running) return only ? running.then(() => run(only)) : running;
    running = (async () => {
      const client = await deps.ma().catch(() => null);
      if (!client) return;
      if (!only) plan();
      const states = chartStates(db);
      for (const l of CHART_LISTS) {
        if (only ? only.includes(l.cc) : due(states[l.cc])) await makeOne(client, l, !!only);
      }
    })().finally(() => { running = null; });
    return running;
  }

  return {
    /** The lists that are due, on their own days (also /admin's "Lag listene som står for tur"). */
    tick: () => run(),
    /** These lists now, by hand, each keeping its weekday (/admin's "Lag på nytt", one at a time). */
    now: (only: readonly string[]) => run(only),
    busy: () => running !== null,
    status: () => {
      const s = chartStates(db);
      return CHART_LISTS.map((l) => ({ ...l, ...s[l.cc], uri: chartUri(s[l.cc]) }));
    },
  };
}
