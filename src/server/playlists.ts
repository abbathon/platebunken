/**
 * "Spillelister" on the older child's wall: each playlist a parent chose
 * (`pb profile <id> --playlist add qobuz://playlist/<id>`, store/playlists.ts) as a row of
 * album sleeves under Topplista, headed with the playlist's own name.
 *
 * Built like Topplista from a playlist (chart.ts), and read with the same read-only commands:
 *
 *   music/item_by_uri { uri: <playlist> }          its name
 *   music/playlists/playlist_tracks                its songs, in its order (the first 48 read)
 *   music/item_by_uri { uri: <album> }             each song's album, whole (albumLookup.ts)
 *
 * A row is its songs' albums, in the order the playlist first reaches each, once each. A song
 * and its album pass her gate exactly as a song on Topplista does (openSearch.ts `gateTracks`:
 * her explicit filter for the song and the album, the block list for every artist on the
 * song); an album is on the row when one of its songs passed. What she is shown is remembered
 * for her like a search result, so she may play and pin exactly that.
 *
 * **What MA is asked, and how often.** A playlist is kept three hours (ten minutes after a
 * failure, and its last good copy for as long as MA cannot give a new one). Due playlists are
 * refreshed one after another, never side by side, and each is two commands plus a lookup for
 * each album not already kept (albumLookup.ts: kept a day, shared with Topplista and "Mer fra",
 * asked one at a time). So a warm refresh of n playlists is 2n commands; a cold one at most
 * 2n + 32n lookups, once (sixteen playlists: 32 commands, and at most 512 lookups the first time). When MA times out, the refresh stops where it is.
 *
 * A playlist that fails is an empty row, which the page does not draw; the others are as
 * they were. The playlist itself is never hers to start.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album, Track } from "../ma/types.ts";
import { playlistRef } from "../store/chart.ts";
import { alignAlbumUris } from "../ma/uris.ts";
import { playlistGroups, playlistLabels } from "../store/playlists.ts";
import { MaTrouble, type AlbumLookup } from "./albumLookup.ts";
import type { GatePolicy } from "./gate.ts";
import { gateTracks, type OpenSearchResult } from "./openSearch.ts";

type Client = Pick<MassClient, "command">;

export const PLAYLIST_TTL_MS = 3 * 3600_000;
export const PLAYLIST_RETRY_MS = 10 * 60_000;
/** Sleeves on a row at most. */
export const ROW_ALBUMS = 24;
/** How far down a playlist is read. */
export const SONGS_READ = 48;
/** How many different albums are asked for per playlist: enough to fill a row once her filter has taken its share. */
export const ALBUMS_ASKED = 32;

/** One playlist as MA gave it, before anyone's filter. Never sent to a page. */
export interface PlaylistList { name: string; tracks: Track[]; albums: Album[] }

/** A row as the page gets it. `name` is the parent's name for the row when there is one, else MA's. */
export interface PlaylistRow { uri: string; name: string; items: OpenSearchResult[]; group?: string | null }

async function fetchPlaylist(client: Client, albums: AlbumLookup, uri: string): Promise<PlaylistList | null> {
  const ref = playlistRef(uri);
  if (!ref) return null;
  const pl = await client.command<{ name?: unknown } | null>("music/item_by_uri", { uri });
  const name = typeof pl?.name === "string" && pl.name.trim() ? pl.name.trim().slice(0, 80) : null;
  if (!name) return null;
  const got = await client.command<Track[]>("music/playlists/playlist_tracks", { item_id: ref.itemId, provider_instance_id_or_domain: ref.provider });
  const tracks = (Array.isArray(got) ? got : []).filter((t) => t?.uri && t.name && t.album?.uri).slice(0, SONGS_READ);
  const found: Album[] = [];
  for (const u of [...new Set(tracks.map((t) => t.album!.uri!))].slice(0, ALBUMS_ASKED)) {
    const a = await albums.get(client, u); // MaTrouble stops the refresh here
    if (a) found.push(a);
  }
  return { name, tracks: alignAlbumUris(tracks, found), albums: found };
}

export interface PlaylistSource {
  /**
   * Each playlist as last given, in the order asked, refreshing those that are due one after
   * another. null for one that has never been given. `ma` answers null when MA is away.
   * Never throws.
   */
  lists(ma: () => Promise<Client | null>, uris: readonly string[]): Promise<(PlaylistList | null)[]>;
  /** What is kept, without asking anyone (Home Assistant's sensors). */
  peek(uris: readonly string[]): (PlaylistList | null)[];
  /** These are due now (a chart list was made again): the next `lists` reads them, and the old copy stands until then. */
  stale?(uris: readonly string[]): void;
}

export function createPlaylistSource(albums: AlbumLookup, opts: { ttlMs?: number; clock?: () => number } = {}): PlaylistSource {
  const ttl = opts.ttlMs ?? PLAYLIST_TTL_MS, clock = opts.clock ?? Date.now;
  const kept = new Map<string, { list: PlaylistList | null; goodAt: number; askedAt: number }>();
  /** One refresh at a time, for every wall: a request that finds one running waits for it. */
  let running: Promise<void> = Promise.resolve();

  const due = (uri: string) => {
    const have = kept.get(uri), now = clock();
    return !have || !(have.list && now - have.goodAt < ttl || now - have.askedAt < Math.min(PLAYLIST_RETRY_MS, ttl));
  };

  async function refresh(ma: () => Promise<Client | null>, uris: readonly string[]): Promise<void> {
    let client: Client | null = null;
    let away = false;
    for (const uri of uris) {
      if (!due(uri)) continue; // done by a refresh this one waited for
      let got: PlaylistList | null = null;
      if (!away) {
        try {
          client ??= await ma();
          if (!client) away = true;
          else got = await fetchPlaylist(client, albums, uri);
        } catch (e) {
          console.warn(`[playlists] ${uri}: ${(e as Error).message}`);
          // MA hung or went away: the rest wait for the next retry rather than pile on.
          if (e instanceof MaTrouble || /not connected|timed out/i.test((e as Error).message)) away = true;
        }
      }
      const t = clock(), have = kept.get(uri);
      kept.set(uri, got ? { list: got, goodAt: t, askedAt: t } : { list: have?.list ?? null, goodAt: have?.goodAt ?? 0, askedAt: t });
    }
  }

  return {
    async lists(ma, uris) {
      if (uris.some(due)) {
        const mine = running.then(() => refresh(ma, uris));
        running = mine.catch(() => undefined);
        await running;
      }
      return uris.map((u) => kept.get(u)?.list ?? null);
    },
    peek: (uris) => uris.map((u) => kept.get(u)?.list ?? null),
    stale(uris) {
      for (const u of uris) { const have = kept.get(u); if (have) kept.set(u, { ...have, goodAt: 0, askedAt: 0 }); }
    },
  };
}

/**
 * What this profile is shown of each playlist: its albums in playlist order, once each, through
 * her gate. A playlist with nothing (never given, failed, all filtered) is an empty row.
 * Headed with the name a parent gave the row (`pb profile <id> --playlist name`), else MA's.
 * Asks MA nothing: every album was looked up when the playlist was.
 */
export async function playlistRowsFor(
  db: DatabaseSync, profileId: string, policy: GatePolicy, uris: readonly string[], lists: readonly (PlaylistList | null)[],
  pinnedUris: ReadonlySet<string>,
): Promise<PlaylistRow[]> {
  const out: PlaylistRow[] = [];
  const labels = playlistLabels(db, profileId);
  const groups = playlistGroups(db, profileId);
  for (let i = 0; i < uris.length; i++) {
    const l = lists[i];
    const items: OpenSearchResult[] = [];
    if (l && policy.gate !== "approval") {
      const songs = await gateTracks(db, null, profileId, policy, l.tracks, l.albums, pinnedUris, { max: SONGS_READ, considered: SONGS_READ });
      const seen = new Set<string>();
      for (const s of songs) {
        if (seen.has(s.album.uri)) continue;
        seen.add(s.album.uri);
        items.push(s.album);
        if (items.length >= ROW_ALBUMS) break;
      }
    }
    out.push({ uri: uris[i], name: (l && labels.get(uris[i])) || (l?.name ?? ""), items, group: groups.get(uris[i]) ?? null });
  }
  return out;
}
