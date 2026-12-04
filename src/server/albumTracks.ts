/**
 * A record's songs for its page (0.9.24), for a record that is not on her wall: one from
 * Platebutikken, Topplista, a playlist row, a card's set or "Mer fra". Her wall's records
 * carry their number line already (crate.ts); these do not, so the page asks here when it
 * opens, and shows the songs when they come.
 *
 * Only for an album this profile was shown through her gate (openSearch.ts `shownAlbum`) and
 * not blocked since; anything else is null and Music Assistant is not asked. Read-only
 * (`music/albums/album_tracks`), sent through the album lookup's one lane (albumLookup.ts
 * `ask`), so it never sits in MA beside a lookup or a play. One request per record she opens,
 * kept a day (at most KEPT_MAX records); "MA could not say" is not kept.
 *
 * With her explicit filter on, a song MA marks explicit is not listed.
 */
import type { MassClient } from "../ma/client.ts";
import type { Track } from "../ma/types.ts";
import type { AlbumLookup } from "./albumLookup.ts";

type Client = Pick<MassClient, "command">;

export const TRACKS_TTL_MS = 24 * 3600_000;
const KEPT_MAX = 500;

export interface PageTrack { n: number; title: string; uri: string | null }

export interface AlbumTracks {
  /** The record's songs, in order; null when MA could not say. Throws nothing. */
  get(client: Client, album: { uri: string; itemId: string; provider: string }, explicitOff: boolean): Promise<PageTrack[] | null>;
}

/** MA's answer as the page's number line: disc by disc, the numeral MA gives (else its place). */
export function pageTracks(raw: readonly Track[], explicitOff: boolean): PageTrack[] {
  const list = raw.filter((t) => t?.name && (explicitOff || t.metadata?.explicit !== true));
  const multi = new Set(list.map((t) => t.disc_number ?? 0)).size > 1;
  const sorted = multi ? [...list].sort((a, b) => (a.disc_number ?? 0) - (b.disc_number ?? 0) || (a.track_number ?? 0) - (b.track_number ?? 0)) : list;
  return sorted.map((t, i) => ({ n: multi ? i + 1 : t.track_number ?? i + 1, title: t.name, uri: t.uri ?? null }));
}

export function createAlbumTracks(lookup: Pick<AlbumLookup, "ask">, opts: { clock?: () => number } = {}): AlbumTracks {
  const clock = opts.clock ?? Date.now;
  const kept = new Map<string, { raw: Track[]; at: number }>();
  return {
    async get(client, album, explicitOff) {
      const k = kept.get(album.uri);
      if (k && clock() - k.at < TRACKS_TTL_MS) return pageTracks(k.raw, explicitOff);
      try {
        const raw = await lookup.ask<Track[]>(client, "music/albums/album_tracks", { item_id: album.itemId, provider_instance_id_or_domain: album.provider });
        const list = Array.isArray(raw) ? raw : [];
        kept.delete(album.uri);
        kept.set(album.uri, { raw: list, at: clock() });
        while (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value!);
        return pageTracks(list, explicitOff);
      } catch (e) {
        console.error(`[tracks] page ${album.uri}: ${(e as Error).message}`);
        return null;
      }
    },
  };
}
