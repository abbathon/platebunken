/**
 * "Synge": karaoke on her wall (src/ui/src/veggen/synge.ts). The page does the singing: the
 * microphones, the effects and the words are all there. This file is what it needs of the server:
 *
 *   the parent's switch    off until turned on in /admin; off, every route here is a 404 and her
 *                          page never asks for a microphone
 *   where the song is      to the millisecond. /api/speaker/now gives whole seconds, which is
 *                          fine for a progress bar and makes a line of words jump
 *   from the top           a song she wants to sing again from its start
 *   her recordings         the newest SONGS_KEPT.syng, in studio_song (schema v13) under her
 *                          profile. Her voice is personal data: it is served back to her own page
 *                          only, never logged, and the parent can delete it all in /admin
 *
 * Her home only: handleHer (herRoutes.ts) has refused every other profile before this is called.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";
import { saveSong, songAudio, songs, validSongMeta } from "../store/studio.ts";
import { voiceRefused } from "./device.ts";
import { json, rawBody } from "./http.ts";

const ENABLED_KEY = "syngeEnabled";
/** "Lampene" (veggen/syngeLys.ts): a lamp for each line she sings. Off until a parent turns it on. */
const LAMPS_KEY = "syngeLamps";
export const syngeLamps = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[LAMPS_KEY] === true;
export const setSyngeLamps = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [LAMPS_KEY]: on });
/** "Treff tonen" (veggen/toner.ts): tunes to sing with the page's own band. Off until a parent turns it on. */
const TONES_KEY = "syngeTones";
export const syngeTones = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[TONES_KEY] === true;
export const setSyngeTones = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [TONES_KEY]: on });
export const syngeEnabled = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[ENABLED_KEY] === true;
export const setSyngeEnabled = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [ENABLED_KEY]: on });

/** 90 s of mono s16 at 24 kHz is 4.32 MB (synge page, TAKE_MAX_S). Six of them: about 26 MB. */
export const SYNGE_MAX_BYTES = 4_500_000;

export const isSyngeRoute = (route: string): boolean => route === "/api/synge" || route.startsWith("/api/synge/");

type Queue = { state?: string; elapsed_time?: number; elapsed_time_last_updated?: number; current_item?: { duration?: number | null; media_item?: { duration?: number | null } | null } | null };

/** Where the song is now, in seconds with its fraction; null when nothing with a length is on. */
export function songAt(q: Queue | null | undefined, nowSec: number): { playing: boolean; elapsed: number } | null {
  if (!q || (q.state !== "playing" && q.state !== "paused")) return null;
  const duration = Number(q.current_item?.media_item?.duration ?? q.current_item?.duration);
  if (!(duration > 0)) return null;
  let at = Number(q.elapsed_time) || 0;
  if (q.state === "playing" && Number.isFinite(q.elapsed_time_last_updated)) at += Math.max(0, nowSec - q.elapsed_time_last_updated!);
  return { playing: q.state === "playing", elapsed: Math.round(Math.max(0, Math.min(at, duration)) * 1000) / 1000 };
}

export interface SyngeCtx {
  db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string;
  player: () => string;
  ma: () => Promise<Pick<MassClient, "command" | "queue"> | null>;
}

export async function handleSynge(c: SyngeCtx): Promise<void> {
  const { db, req, res, route, method, profileId } = c;
  if (!syngeEnabled(db, profileId)) return json(res, 404, { ok: false, error: "Synge is off" });

  if (route === "/api/synge" && method === "GET") return json(res, 200, { ok: true, lamps: syngeLamps(db, profileId), tones: syngeTones(db, profileId) });

  if (route === "/api/synge/now" && method === "GET") {
    const out = c.player(), client = out ? await c.ma() : null;
    return json(res, 200, { now: client ? songAt(client.queue(out) as Queue | undefined, Date.now() / 1000) : null });
  }
  if (route === "/api/synge/restart" && method === "POST") {
    const out = c.player(), client = out ? await c.ma() : null;
    if (!client || !songAt(client.queue(out) as Queue | undefined, Date.now() / 1000)) return json(res, 200, { ok: false });
    try {
      await client.command("player_queues/seek", { queue_id: out, position: 0 });
      return json(res, 200, { ok: true });
    } catch (e) {
      console.error(`[synge] restart: ${(e as Error).message}`);
      return json(res, 200, { ok: false });
    }
  }

  // Her voice: her own kiosk alone (device.ts).
  if (route.startsWith("/api/synge/songs") && voiceRefused(db, profileId, req)) return json(res, 403, { ok: false, error: "not this kiosk" });
  if (route === "/api/synge/songs" && method === "GET") return json(res, 200, { songs: songs(db, profileId, "syng") });
  if (route === "/api/synge/songs" && method === "POST") {
    const q = new URL(req.url ?? "/", "http://x").searchParams;
    const rate = Number(q.get("rate"));
    if (!Number.isInteger(rate) || rate < 8000 || rate > 48000) return json(res, 400, { ok: false, error: "rate" });
    const meta = validSongMeta(q.get("meta"));
    if (!meta) return json(res, 400, { ok: false, error: "meta" });
    const pcm = await rawBody(req, SYNGE_MAX_BYTES);
    if (!pcm || pcm.length < 2 || pcm.length % 2) return json(res, 400, { ok: false, error: "audio" });
    return json(res, 200, { ok: true, song: saveSong(db, profileId, { kind: "syng", rate, meta }, pcm) });
  }
  const one = /^\/api\/synge\/songs\/([\w-]{1,64})\.pcm$/.exec(route);
  if (one && method === "GET") {
    const s = songAudio(db, profileId, one[1]!);
    if (!s) return json(res, 404, { ok: false });
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": s.pcm.length, "x-rate": String(s.rate), "cache-control": "no-store" });
    res.end(s.pcm);
    return;
  }
  return json(res, 404, { ok: false });
}
