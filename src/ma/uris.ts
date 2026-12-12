/**
 * Music Assistant writes one item two ways: with the provider's domain (`qobuz://album/7`) or with
 * its instance (`qobuz--s7dwSf7S://album/7`). A Qobuz playlist names its songs' albums the same way
 * the album lookup answers; a playlist in MA's own library (our chart lists, 0.9.44) does not
 * (seen live 2026-12-12: songs `qobuz://album/…`, albums `qobuz--s7dwSf7S://album/…`), and every
 * song fell out of her gate for want of its album.
 */
import type { Album, Track } from "./types.ts";

/** `qobuz--x1y2://playlist/7` → `qobuz://playlist/7`; any other uri as it is. */
export function domainUri(uri: string): string {
  return uri.replace(/^([a-z0-9_]+)--[A-Za-z0-9]+:\/\//, "$1://");
}

/** Each song's album uri written the way its looked-up album is, when they are the same album. */
export function alignAlbumUris(tracks: readonly Track[], albums: readonly Album[]): Track[] {
  const byDomain = new Map(albums.filter((a) => a?.uri).map((a) => [domainUri(a.uri!), a.uri!] as const));
  return tracks.map((t) => {
    const u = t.album?.uri;
    const same = u ? byDomain.get(domainUri(u)) : undefined;
    return same && same !== u ? { ...t, album: { ...t.album!, uri: same } } : t;
  });
}
