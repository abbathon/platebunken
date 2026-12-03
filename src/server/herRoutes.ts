/**
 * What she can do on her wall (Veggen) beyond playing and pinning: take a record down, step
 * back in a story, the sleep timer, her own shelves, sending a record to her brother's review
 * queue, and having a title read aloud.
 *
 * Their own file, called from one line in app.ts, so the routes that defend the approval gate
 * stay where they were. The rule for every route here: **her home only**. A profile that does
 * not get Veggen (home.ts) is answered 403 before anything is read or changed, so none of this
 * is a new door on her brother's kiosk.
 *
 * As everywhere on her wall, a refusal is quiet: the page shows her nothing it was not asked
 * to say, and the device never asks her a question.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { withdraw } from "../store/crate.ts";
import type { Profile } from "../store/profiles.ts";
import { homeFor } from "./home.ts";
import { body, json } from "./http.ts";
import { seekPosition } from "./nowPlaying.ts";

/** The routes of this file that are not already under a child prefix app.ts knows (`surfaceOf`). */
export const isHerRoute = (route: string): boolean => route === "/api/unpin";

export interface HerCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  /** Her speaker's id, or "" when none is chosen. */
  player: () => string;
  /** Her room's volume ceiling (ceiling.ts). */
  ceiling: () => number;
  /** Music Assistant, or null when it is not configured or will not answer. Never throws. */
  ma: () => Promise<(Pick<MassClient, "command" | "queue"> & Partial<Pick<MassClient, "player">>) | null>;
}

const MINE = new Set(["POST /api/unpin", "POST /api/speaker/seek"]);

/** One step in a story: `,` and `.` on her keyboard. */
const SEEK_STEP_SEC = 10;

/** true when the request was one of these routes and has been answered. */
export async function handleHer(c: HerCtx): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (!MINE.has(`${method} ${route}`)) return false;
  if (homeFor(profile) !== "veggen") { json(res, 403, { ok: false, error: "only on a wall" }); return true; }

  /**
   * "Ta ned fra veggen": the store's withdraw, which the parent's /admin already uses for his
   * crate. Her position stays hers and her hearts stay on the songs, so hanging it up again
   * (`/api/pin`, which restores a withdrawn pin) gives back exactly the record she had. It
   * stays in "Hva spilte jeg?" and stays playable: taking a sleeve down is not a block.
   */
  if (route === "/api/unpin") {
    const uri = String((await body(req)).uri ?? "");
    if (!uri) { json(res, 400, { ok: false, error: "no album uri" }); return true; }
    json(res, 200, { ok: withdraw(db, profile.id, uri) });
    return true;
  }

  /**
   * Ten seconds back or forward in a podcast, a hørespill or an audiobook, and in nothing else
   * (nowPlaying.ts `isStory`): a song is a thing you let run, and a station has no "back".
   *
   * One command, `player_queues/seek` with the queue and an absolute `position` in seconds,
   * read from Music Assistant's own source for 2.9.9 and 2.10.15
   * (controllers/player_queues: `seek(queue_id, position)`), which refuses a position past the
   * item's duration. Absolute and not MA's relative `player_queues/skip`, because that one adds
   * to the queue's `elapsed_time` snapshot, which does not tick (ma/types.ts): pressed twenty
   * seconds after MA last reported, "ten back" would land thirty back.
   */
  if (route === "/api/speaker/seek") {
    const by = (await body(req)).by;
    if (by !== SEEK_STEP_SEC && by !== -SEEK_STEP_SEC) { json(res, 400, { ok: false, error: "by must be 10 or -10" }); return true; }
    const out = c.player();
    const client = out ? await c.ma() : null;
    const position = client ? seekPosition(client.queue(out), Date.now() / 1000, by) : null;
    if (!client || position === null) { json(res, 200, { ok: false }); return true; }
    try {
      await client.command("player_queues/seek", { queue_id: out, position });
      json(res, 200, { ok: true, position });
    } catch (e) {
      console.error(`[speaker] seek: ${(e as Error).message}`);
      json(res, 200, { ok: false });
    }
    return true;
  }
  return false;
}
