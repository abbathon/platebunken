/**
 * "Topplista · Pop" on the older child's wall (docs/research/20-qobuz-charts.md).
 *
 * Music Assistant is the only thing this server talks to, and MA has no command that means
 * "Qobuz's pop chart". What it has, read from its source:
 *
 *   1. A playlist. `music/playlists/playlist_tracks` lists any playlist a provider can open,
 *      in the playlist's own order (MA 2.10 and 2.11). So a parent may choose one
 *      (`pb profile <id> --chart set qobuz://playlist/<id>`, store/chart.ts), and that
 *      playlist's first songs are the list. When one is chosen it is the only source.
 *   2. Qobuz's "most streamed" albums. From MA 2.11 the Qobuz provider answers
 *      `music/recommendations/items` (provider "qobuz", item_id "most_streamed") with Qobuz's
 *      `album/getFeatured?type=most-streamed`, 50 albums in Qobuz's order, every genre. MA
 *      passes no genre, so the pop ones are picked here by the genre name MA carries
 *      (`metadata.genres`). On MA 2.10 the command exists and answers an empty list for
 *      Qobuz, which is "no list": the row is not drawn.
 *
 * The list is the same for everyone, so it is fetched once and kept: three hours, and past
 * that for as long as MA cannot give a new one (the last good value). What a profile may see
 * of it is decided on every request and never kept: her explicit filter and the block list,
 * through the same gate as a search result (openSearch.ts), which also remembers what she was
 * shown so the play gate and `/api/pin` take exactly that and nothing else.
 *
 * Just the list. No "new this week", no arrows, no weeks-on-chart: the device does not hand
 * out reasons to come back (ARCHITECTURE.md §2).
 */
import { alignAlbumUris } from "../ma/uris.ts";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album, Track } from "../ma/types.ts";
import { playlistRef } from "../store/chart.ts";
import { createAlbumLookup, type AlbumLookup } from "./albumLookup.ts";
import type { GatePolicy } from "./gate.ts";
import { gateAlbums, gateTracks, type OpenSearchResult } from "./openSearch.ts";

type Client = Pick<MassClient, "command">;

/** How long a fetched list is served before MA is asked again. */
export const CHART_TTL_MS = 3 * 3600_000;
/** After MA failed to give a list: how long before it is asked again. */
export const CHART_RETRY_MS = 10 * 60_000;
/** Places on her wall: one row of covers. */
export const CHART_PLACES = 10;
/** How far down a playlist is read to fill them once her filter has taken its share. */
const SONGS_CONSIDERED = 40;

export interface ChartEntry {
  /** 1, 2, 3… among what she is shown. What was dropped leaves no gap. */
  place: number;
  /** What Enter plays and what a pin hangs up. */
  album: OpenSearchResult;
  /** A list of songs: the song, so its album starts from it. null on a list of albums. */
  track: { uri: string; title: string; artist: string; n: number | null } | null;
}

/** The list as MA gave it, before anyone's filter. Never sent to a page. */
export type ChartList =
  | { kind: "albums"; albums: Album[] }
  | { kind: "tracks"; tracks: Track[]; albums: Album[] };

const size = (l: ChartList) => (l.kind === "albums" ? l.albums.length : l.tracks.length);

/** Qobuz names an album's genre ("Pop", "Pop/Rock", "K-Pop"); MA carries the name only. */
const isPop = (a: Album): boolean => (a.metadata?.genres ?? []).some((g) => /pop/i.test(String(g)));

async function mostStreamedPop(client: Client): Promise<ChartList | null> {
  const got = await client.command<(Album & { media_type?: string })[]>("music/recommendations/items", { provider: "qobuz", item_id: "most_streamed" });
  const albums = (Array.isArray(got) ? got : []).filter((a) => a?.uri && a.name && (a.media_type ?? "album") === "album");
  // Nothing at all is "MA has no such row" (2.10) and keeps what was there; a row with no pop on it is an answer.
  return albums.length ? { kind: "albums", albums: albums.filter(isPop) } : null;
}

async function playlist(client: Client, albums: AlbumLookup, uri: string): Promise<ChartList | null> {
  const ref = playlistRef(uri);
  if (!ref) return null;
  const got = await client.command<Track[]>("music/playlists/playlist_tracks", { item_id: ref.itemId, provider_instance_id_or_domain: ref.provider });
  const tracks = (Array.isArray(got) ? got : []).filter((t) => t?.uri && t.name && t.album?.uri).slice(0, SONGS_CONSIDERED);
  if (!tracks.length) return null;
  // Each song's album, asked for whole: that is where its marking and its artwork are
  // (openSearch.ts does the same for a song in a search). One that MA cannot find is left
  // out, and its songs with it. Asked one at a time and kept a day, shared with the
  // playlists on her wall (albumLookup.ts); MA hanging stops the list here.
  const found: Album[] = [];
  for (const u of new Set(tracks.map((t) => t.album!.uri!))) {
    const a = await albums.get(client, u);
    if (a) found.push(a);
  }
  return { kind: "tracks", tracks: alignAlbumUris(tracks, found), albums: found };
}

export interface ChartSource {
  /**
   * The list for this choice of playlist (null: MA's own row), or null when there has never
   * been one. `ma` is asked for only when the kept list is due; it answers null when Music
   * Assistant is away. Never throws.
   */
  list(ma: () => Promise<Client | null>, playlistUri: string | null): Promise<ChartList | null>;
  /** The kept list for this choice, without asking anyone (Home Assistant's sensor). */
  peek(playlistUri: string | null): ChartList | null;
}

export function createChartSource(ttlMs = CHART_TTL_MS, clock: () => number = Date.now, albums: AlbumLookup = createAlbumLookup({ clock })): ChartSource {
  const kept = new Map<string, { list: ChartList | null; goodAt: number; askedAt: number }>();
  const asking = new Map<string, Promise<ChartList | null>>();
  return {
    peek: (playlistUri) => kept.get(playlistUri ?? "")?.list ?? null,
    async list(ma, playlistUri) {
      const key = playlistUri ?? "";
      const have = kept.get(key);
      const now = clock();
      const fresh = have && (have.list && now - have.goodAt < ttlMs || now - have.askedAt < Math.min(CHART_RETRY_MS, ttlMs));
      if (fresh) return have.list;
      let p = asking.get(key);
      if (!p) {
        p = (async () => {
          let got: ChartList | null = null;
          try {
            const client = await ma();
            if (client) got = playlistUri ? await playlist(client, albums, playlistUri) : await mostStreamedPop(client);
          } catch (e) {
            console.warn(`[chart] ${(e as Error).message}`);
          }
          const t = clock();
          // The last good list stays when MA has nothing to say now.
          kept.set(key, got ? { list: got, goodAt: t, askedAt: t } : { list: have?.list ?? null, goodAt: have?.goodAt ?? 0, askedAt: t });
          asking.delete(key);
          return kept.get(key)!.list;
        })();
        asking.set(key, p);
      }
      return p;
    },
  };
}

/** What this profile is shown of the list, in order, with places 1…n. Remembered for the play gate. */
export async function chartFor(
  db: DatabaseSync, profileId: string, policy: GatePolicy, list: ChartList | null, pinnedUris: ReadonlySet<string>,
): Promise<ChartEntry[]> {
  if (!list || !size(list) || policy.gate === "approval") return [];
  if (list.kind === "albums") {
    return gateAlbums(db, profileId, policy, list.albums, pinnedUris, CHART_PLACES).map((album, i) => ({ place: i + 1, album, track: null }));
  }
  const songs = await gateTracks(db, null, profileId, policy, list.tracks, list.albums, pinnedUris, { max: CHART_PLACES, considered: SONGS_CONSIDERED });
  return songs.map((s, i) => ({ place: i + 1, album: s.album, track: { uri: s.uri, title: s.title, artist: s.artist, n: s.n } }));
}
