/**
 * The listening numbers on the wire: `/api/stats` for the parent's two surfaces, and the
 * billboard that rides along with `/api/crate` for the child's.
 *
 * Covers become paths to this server's own image proxy here, the same way `crate.ts` does it,
 * so neither page ever learns a Music Assistant address.
 */
import type { DatabaseSync } from "node:sqlite";
import { stats, topAlbums, topTracks } from "../store/stats.ts";
import { coverPath } from "../ma/images.ts";

const cover = (proxyId: string | null) =>
  proxyId ? { sm: coverPath(proxyId, 160, 2), lg: coverPath(proxyId, 512, 2) } : null;

/** The windows a parent can pick between. Anything else falls back to the month. */
export const STATS_WINDOWS = [7, 30, 0] as const;

export function wireStats(db: DatabaseSync, profileId: string, days: number) {
  const window = (STATS_WINDOWS as readonly number[]).includes(days) ? days : 30;
  const s = stats(db, profileId, window);
  const withCover = <T extends { coverProxyId: string | null }>({ coverProxyId, ...rest }: T) =>
    ({ ...rest, cover: cover(coverProxyId) });
  return {
    ...s,
    topAlbums: s.topAlbums.map(withCover),
    topTracks: s.topTracks.map(withCover),
    firstPlays: s.firstPlays.map(withCover),
  };
}

/**
 * The child's billboard: his top records and top tracks over the last thirty days.
 *
 * Thirty days rather than all time so it moves. An all-time chart settles within a few weeks
 * into the same seven records forever, and a chart that never changes is a shelf he stops
 * visiting. Seven of each, because seven rows of covers are what fit beside one another on the
 * kiosk without scrolling — and a billboard you scroll is not a billboard.
 *
 * Sent as uris into the crate plus play counts, the same way the shelves are, so a record can
 * only ever reach the billboard by already being on his grid.
 */
export const BILLBOARD_DAYS = 30;
export const BILLBOARD_SIZE = 7;

export function wireBillboard(db: DatabaseSync, profileId: string, at: Date = new Date()) {
  const since = new Date(at.getFullYear(), at.getMonth(), at.getDate() - (BILLBOARD_DAYS - 1)).toISOString();
  return {
    albums: topAlbums(db, profileId, since, BILLBOARD_SIZE).map((a) => ({ uri: a.uri, plays: a.plays })),
    tracks: topTracks(db, profileId, since, BILLBOARD_SIZE).map((t) => ({ uri: t.uri, n: t.n, plays: t.plays })),
  };
}
