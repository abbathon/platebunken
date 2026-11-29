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
 * end to fill towards), or a queue that is idle. Same rule as the visualiser — draw nothing
 * rather than something fake.
 */
import type { PlayerQueue } from "./types.ts";

export interface Position {
  albumUri: string | null;
  trackUri: string | null;
  trackNumber: number | null;
  elapsedSec: number;
  durationSec: number;
  playing: boolean;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function positionOf(q: PlayerQueue | null | undefined, nowSec: number): Position | null {
  if (!q || !q.current_item) return null;
  if (q.state !== "playing" && q.state !== "paused") return null;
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
    elapsedSec,
    durationSec,
    playing,
  };
}
