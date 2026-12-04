/**
 * Ten seconds back or forward in a story on her speaker: a podcast, a hørespill or an
 * audiobook, and nothing else (nowPlaying.ts `isStory`). A song is a thing you let run, and a
 * station has no "back".
 *
 * One command, `player_queues/seek` with the queue and an absolute `position` in seconds, read
 * from Music Assistant's own source at 2.9.9 (controllers/player_queues.py) and 2.10.15
 * (controllers/player_queues/controller.py): `seek(queue_id, position)`, which refuses a
 * position past the item's duration. Absolute and not MA's relative `player_queues/skip`,
 * because that one adds to the queue's `elapsed_time`, which as this client sees it is a
 * snapshot that does not tick (ma/types.ts): the position is worked out here instead, the way
 * the now-playing bar does it.
 */
import type { MassClient } from "../ma/client.ts";
import type { PlayerQueue } from "../ma/types.ts";
import { isStory } from "./nowPlaying.ts";

/** One step: `,` and `.` on her keyboard. */
export const SEEK_STEP_SEC = 10;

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

/**
 * Step in the story on `player`. The position it was sent to, or null when nothing that can
 * be stepped in is on, or MA refused. Never throws.
 */
export async function seekStory(
  client: Pick<MassClient, "command" | "queue">, player: string, by: number, nowSec = Date.now() / 1000,
): Promise<number | null> {
  const position = seekPosition(client.queue(player), nowSec, by);
  if (position === null) return null;
  try {
    await client.command("player_queues/seek", { queue_id: player, position });
    return position;
  } catch (e) {
    console.error(`[speaker] seek: ${(e as Error).message}`);
    return null;
  }
}
