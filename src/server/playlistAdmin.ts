/**
 * Her playlists, chosen in /admin → Oppsett (0.9.43). Until now only `pb profile <id> --playlist`
 * inside the container could change them, so the parent had to ask for every one.
 *
 * Three things the card needs from Music Assistant, all read-only:
 *
 *   search   MA's search for playlists (Qobuz's own and its users'), each with who made it
 *   preview  one playlist: its songs, how many of the first SONGS_READ are explicit (her filter
 *            takes those out), how many records, the first artists
 *   status   each of her playlists as her shop shows it: how many records pass her filter now,
 *            so a playlist someone else made that went empty is visible (a crate she no longer has)
 *
 * MA's search answers with the provider instance (`qobuz--x1y2://playlist/7`); the uri kept is the
 * domain's (`qobuz://playlist/7`), as `pb` and the old rows use, so one playlist is one uri.
 *
 * Nothing here throws at the page: MA away is an empty answer and a log line.
 */
import type { MassClient } from "../ma/client.ts";
import type { MediaMetadata, Track } from "../ma/types.ts";
import { coverPath, coverProxyId } from "../ma/images.ts";
import { playlistRef } from "../store/chart.ts";
import { SONGS_READ } from "./playlists.ts";

type Client = Pick<MassClient, "command">;

interface MaPlaylist { uri?: string; name?: string; owner?: string; metadata?: MediaMetadata; item_id?: string; provider?: string }

export interface PlaylistHit { uri: string; name: string; owner: string | null; cover: { sm: string; lg: string } | null }
export interface PlaylistPreview { uri: string; name: string; owner: string | null; songs: number; explicit: number; read: number; records: number; artists: string[] }

/** `qobuz--x1y2://playlist/7` → `qobuz://playlist/7`; any other uri as it is. */
export function domainUri(uri: string): string {
  return uri.replace(/^([a-z0-9_]+)--[A-Za-z0-9]+:\/\//, "$1://");
}

const coverOf = (it: MaPlaylist) => {
  const id = coverProxyId(it as never);
  return id ? { sm: coverPath(id, 160, 2), lg: coverPath(id, 256, 2) } : null;
};

/** Playlists for a search: at most 30, once each, Qobuz's own first (they are kept up to date). */
export async function searchPlaylists(client: Client | null, query: string, log = (m: string) => console.warn(`[playlists] ${m}`)): Promise<PlaylistHit[]> {
  const q = query.trim();
  if (!client || !q) return [];
  try {
    const found = await client.command<{ playlists?: MaPlaylist[] }>("music/search", { search_query: q, media_types: ["playlist"], limit: 30, library_only: false });
    const out: PlaylistHit[] = [];
    for (const it of found?.playlists ?? []) {
      if (!it?.uri || !it.name) continue;
      const uri = domainUri(it.uri);
      if (!playlistRef(uri) || out.some((x) => x.uri === uri)) continue;
      out.push({ uri, name: it.name.slice(0, 120), owner: it.owner?.trim() || null, cover: coverOf(it) });
    }
    const editorial = (h: PlaylistHit) => (h.owner && /^qobuz\b/i.test(h.owner) ? 0 : 1);
    return out.map((h, i) => ({ h, i })).sort((a, b) => editorial(a.h) - editorial(b.h) || a.i - b.i).map((x) => x.h);
  } catch (e) {
    log(`search "${q}": ${(e as Error).message}`);
    return [];
  }
}

/** What one playlist holds, before her filter; null when MA cannot say. */
export async function previewPlaylist(client: Client | null, uri: string, log = (m: string) => console.warn(`[playlists] ${m}`)): Promise<PlaylistPreview | null> {
  const ref = playlistRef(uri);
  if (!client || !ref) return null;
  try {
    const pl = await client.command<MaPlaylist | null>("music/item_by_uri", { uri });
    if (!pl?.name) return null;
    const got = await client.command<Track[]>("music/playlists/playlist_tracks", { item_id: ref.itemId, provider_instance_id_or_domain: ref.provider });
    const all = (Array.isArray(got) ? got : []).filter((t) => t?.uri && t.name);
    const read = all.slice(0, SONGS_READ);
    const artists = [...new Set(read.map((t) => t.artists?.[0]?.name).filter((n): n is string => !!n))].slice(0, 6);
    return {
      uri, name: pl.name, owner: pl.owner?.trim() || null, songs: all.length, read: read.length,
      explicit: read.filter((t) => (t.metadata as { explicit?: boolean } | undefined)?.explicit === true).length,
      records: new Set(read.map((t) => t.album?.uri).filter(Boolean)).size,
      artists,
    };
  } catch (e) {
    log(`preview ${uri}: ${(e as Error).message}`);
    return null;
  }
}

/**
 * How a playlist stands in her shop: "ok" with records, "empty" when MA gave it but nothing
 * passes her filter or it has no songs, "unknown" when MA has never given it (gone, or MA away).
 */
export function playlistStatus(given: boolean, records: number): "ok" | "empty" | "unknown" {
  return !given ? "unknown" : records > 0 ? "ok" : "empty";
}
