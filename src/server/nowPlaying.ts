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

/** How close to the end a step forward may land: the story then ends by itself, never by a seek past it. */
const END_MARGIN_SEC = 2;

/**
 * Where a step of `by` seconds lands in the story that is on, in whole seconds, never before
 * its start or past its end. null when nothing that can be stepped in is on.
 */
export function seekPosition(q: PlayerQueue | null | undefined, nowSec: number, by: number): number | null {
  if (!q || !isStory(q) || (q.state !== "playing" && q.state !== "paused")) return null;
  const duration = Number(q.current_item!.media_item!.duration ?? q.current_item!.duration);
  let at = Number(q.elapsed_time) || 0;
  if (q.state === "playing" && Number.isFinite(q.elapsed_time_last_updated)) at += Math.max(0, nowSec - q.elapsed_time_last_updated);
  return Math.round(Math.max(0, Math.min(Math.max(0, duration - END_MARGIN_SEC), at + by)));
}

export function nowFrom(q: PlayerQueue | null | undefined, nowSec: number, coverFor: CoverFor = () => null): WireNowPlaying {
  const item = q?.current_item;
  if (!q || !item || (q.state !== "playing" && q.state !== "paused")) return IDLE;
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
    state: q.state,
    uri: albumUri ?? media?.uri ?? null,
    title,
    sub: [artist, albumName].filter(Boolean).join(" · "),
    track: media?.track_number ?? null,
    elapsed: Math.max(0, Math.round(Number.isFinite(duration) && duration > 0 ? Math.min(elapsed, duration) : elapsed)),
    duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
    cover: proxy ? { sm: coverPath(proxy, 80, 2), lg: coverPath(proxy, 256, 2) } : null,
    ...(isStory(q) ? { seek: true as const } : {}),
  };
}
