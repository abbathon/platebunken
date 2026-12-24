/**
 * What is on a profile's speaker, as her page's now-playing bar shows it.
 *
 * Read from the queue Music Assistant last pushed to this process (client.ts keeps every
 * queue from its events), so answering costs no round trip and asks MA nothing new. His page
 * never calls this: his crate knows what he pressed and that is all it draws.
 *
 * `elapsed_time` is a snapshot that does not tick (types.ts, PlayerQueue), so the position is
 * that snapshot plus the wall-clock time since, while playing. The page interpolates between
 * polls the same way.
 */
import type { PlayerQueue } from "../ma/types.ts";
import { coverProxyId } from "../ma/images.ts";
import { coverPath } from "../ma/images.ts";
import type { Brand } from "./nrkArt.ts";

export interface WireNowPlaying {
  state: "playing" | "paused" | "idle";
  /** The album's uri for a track, else the item's own (a station, an episode, a book). */
  uri: string | null;
  title: string;
  sub: string;
  /** Track number within the album, when it is one. */
  track: number | null;
  /** Seconds into the current item, as of `at`. */
  elapsed: number;
  /** Seconds. null for a live station or when MA does not say. */
  duration: number | null;
  cover: { sm: string; lg: string } | null;
  /** Present (true) only for a podcast episode or an audiobook: she may step ten seconds in it. */
  seek?: true;
  /** NRK's own picture for an NRK station, added by the route (nrkArt.ts). */
  brand?: Brand;
  /** The song's own uri, when `uri` is its record's: what plays it again from the top. */
  song?: string;
  /** The record the song is from, apart from the song: what hangs on her wall if she wants it there. */
  album?: { title: string; artist: string };
  /** Added by the route: her own gate lets her hang this record up (app.ts, pinRecord). */
  mayHang?: true;
}

export const IDLE: WireNowPlaying = Object.freeze({
  state: "idle", uri: null, title: "", sub: "", track: null, elapsed: 0, duration: null, cover: null,
}) as WireNowPlaying;

/** A cover for an album uri the store knows, so a track shows its sleeve rather than nothing. */
export type CoverFor = (albumUri: string) => string | null;

/**
 * Something told, not sung: a podcast episode (hørespill among them) or an audiobook, with a
 * known length. Only these can be stepped in. Read from MA's own media type when the item
 * carries one, else from its uri (`<provider instance>://<media type>/<id>`).
 */
export function isStory(q: PlayerQueue | null | undefined): boolean {
  const item = q?.current_item;
  const media = item?.media_item as ({ uri?: string; media_type?: string; duration?: number } | null | undefined);
  if (!q || !item || !media?.uri) return false;
  const type = media.media_type ?? /^[^:/]+:\/\/([a-z_]+)\//.exec(media.uri)?.[1] ?? "";
  const duration = Number(media.duration ?? item.duration);
  return (type === "podcast_episode" || type === "audiobook") && Number.isFinite(duration) && duration > 0;
}

/** How long a stopped queue still counts as paused: an evening's pause carries on next morning, yesterday's does not. */
export const PARKED_SEC = 12 * 3600;

/**
 * Playing, paused or idle, as a person in the room would say it. Music Assistant sends stop to a
 * queue paused for 30 s and calls it idle from then on (player_queues `_watch_pause`), but it
 * keeps the item, and its play carries the song on from where it was. That is still a pause. A
 * queue that played to its end (`ended`) is not: play starts that one over.
 */
export function queueState(q: PlayerQueue | null | undefined, nowSec: number): WireNowPlaying["state"] {
  if (!q?.current_item) return "idle";
  if (q.state === "playing" || q.state === "paused") return q.state;
  return !q.ended && nowSec - q.elapsed_time_last_updated < PARKED_SEC ? "paused" : "idle";
}

export function nowFrom(q: PlayerQueue | null | undefined, nowSec: number, coverFor: CoverFor = () => null): WireNowPlaying {
  const item = q?.current_item;
  const state = queueState(q, nowSec);
  if (!q || !item || state === "idle") return IDLE;
  const media = item.media_item ?? null;
  const albumUri = media?.album?.uri ?? null;
  const artist = media?.artists?.[0]?.name ?? "";
  const title = media?.name ?? item.name ?? "";
  const albumName = media?.album?.name ?? "";
  const proxy = (albumUri ? coverFor(albumUri) : null) ?? (media ? coverProxyId(media) : null);
  const duration = Number(media?.duration ?? item.duration);
  let elapsed = Number(q.elapsed_time) || 0;
  if (q.state === "playing" && Number.isFinite(q.elapsed_time_last_updated)) {
    elapsed += Math.max(0, nowSec - q.elapsed_time_last_updated);
  }
  return {
    state,
    uri: albumUri ?? media?.uri ?? null,
    title,
    sub: [artist, albumName].filter(Boolean).join(" · "),
    track: media?.track_number ?? null,
    elapsed: Math.max(0, Math.round(Number.isFinite(duration) && duration > 0 ? Math.min(elapsed, duration) : elapsed)),
    duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
    cover: proxy ? { sm: coverPath(proxy, 80, 2), lg: coverPath(proxy, 256, 2) } : null,
    ...(isStory(q) ? { seek: true as const } : {}),
    ...(albumUri && media?.uri ? { song: media.uri } : {}),
    ...(albumUri && albumName ? { album: { title: albumName, artist } } : {}),
  };
}
