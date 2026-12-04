/**
 * Where in the track the speaker actually is — for the bar that fills along the playing row.
 *
 * MA's `elapsed_time` is a snapshot stamped at `elapsed_time_last_updated` and does not tick
 * (types.ts), so while playing the true position is the snapshot plus the wall-clock time since
 * the stamp. Projected HERE, on the server, against the same clock family MA stamps with: the
 * page then only needs "this many seconds in, as of when you received it", and a kiosk whose
 * clock is a minute off still draws the right bar.
 *
 * Null whenever there is nothing honest to draw: no current item, no duration (a stream has no
 * end to fill towards), or a queue that is idle or played to its end. Same rule as the
 * visualiser — draw nothing rather than something fake.
 *
 * The same answer is how his page knows what is on at all (ui/src/playback.ts): which record,
 * which track of it, and whether it sounds. So it also says which disc the track is on and
 * where in MA's queue it is: the page's own list is the first of each track number
 * (store/crate.ts `setTracks`) and can be shorter than the queue, so a track number alone
 * lit row 1 while disc 2's first track played.
 */
import type { PlayerQueue } from "./types.ts";

export interface Position {
  albumUri: string | null;
  trackUri: string | null;
  trackNumber: number | null;
  /** The track's disc, or null when MA does not say (it writes 0 for that). */
  discNumber: number | null;
  elapsedSec: number;
  durationSec: number;
  playing: boolean;
  /** 0-based place in MA's queue, and how many items it holds. */
  queueIndex: number | null;
  queueItems: number;
}

/**
 * Two MA uris for one item. MA 2.10 names the provider *instance* in the uris it reports
 * (`qobuz--abc://track/7`) while the store holds the domain (`qobuz://track/7`, client.ts
 * `playAlbum`); the kind and the id are the same in both.
 */
const plain = (uri: string): string => uri.replace(/^([a-z0-9_]+)--[^:/]*:\/\//i, "$1://");
export function sameUri(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && plain(a) === plain(b);
}

/**
 * Is the queue on its last item with nowhere to go? MA's `next` returns without doing anything
 * there (player_queues `next`: `_get_next_index` is None; read in 2.9.9, 2.10.0 and 2.10.15),
 * so the sound carries on. Unknown is false: the command is then sent as before.
 */
export function atQueueEnd(q: PlayerQueue | null | undefined): boolean {
  if (!q || q.current_index === null || q.current_index === undefined || !(q.items > 0)) return false;
  if (q.repeat_mode && q.repeat_mode !== "off") return false;
  return q.current_index >= q.items - 1;
}

/**
 * Is the queue parked on this record, so that MA's play carries it on? Paused; or idle with its
 * item kept, which is what MA makes of a queue paused for 30 s (`_watch_pause` sends stop, and
 * play then resumes at `resume_pos`). Not a queue that ended: play starts that one over.
 * `trackUris` are the record's own tracks, for a queue whose album uri is of another kind
 * (a library album whose tracks are the provider's).
 */
export function queueHolds(q: PlayerQueue | null | undefined, albumUri: string, trackUris: readonly (string | null)[]): boolean {
  const media = q?.current_item?.media_item;
  if (!q || !media || q.ended) return false;
  return sameUri(media.album?.uri, albumUri) || trackUris.some((u) => sameUri(u, media.uri));
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function positionOf(q: PlayerQueue | null | undefined, nowSec: number): Position | null {
  if (!q || !q.current_item) return null;
  if (q.ended || (q.state !== "playing" && q.state !== "paused")) return null;
  const item = q.current_item;
  const media = item.media_item ?? null;
  // The queue's duration is the one MA buffered; the catalogue's is the fallback (listens.ts).
  const durationSec = num(item.duration) ?? num(media?.duration);
  if (!durationSec || durationSec <= 0) return null;

  const playing = q.state === "playing";
  const base = num(q.elapsed_time) ?? 0;
  const stamp = num(q.elapsed_time_last_updated);
  const drift = playing && stamp ? Math.max(0, nowSec - stamp) : 0;
  const elapsedSec = Math.min(durationSec, Math.max(0, base + drift));

  return {
    albumUri: media?.album?.uri ?? null,
    trackUri: media?.uri ?? null,
    trackNumber: num(media?.track_number),
    discNumber: num(media?.disc_number) || null,
    elapsedSec,
    durationSec,
    playing,
    queueIndex: num(q.current_index),
    queueItems: num(q.items) ?? 0,
  };
}
