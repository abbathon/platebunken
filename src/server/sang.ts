/**
 * "Sangstjerner", the singing game with bars, on both kiosks (src/ui/src/studio/games/sang/): the real
 * record plays, the words and the tones come line by line, and the voice paints the bars.
 *
 *   the songs    prepared ones only: one JSON file each, in the folder `sanger` beside the database.
 *                A note file (notes.ts) laid over one recording, so its times are the record's own.
 *                They are the family's, and are never in this repository or in the image. No folder,
 *                no game
 *   the shelf    every song, on both kiosks, but for those a parent has taken away in /admin
 *   the hearts   the child's own favourites, kept here, so they outlive the page
 *   the record   played by itself, not with the album it is on, so nothing starts under the applause.
 *                A prepared song is the parent's own choice, so it need not hang in the crate
 *   where it is  to the millisecond, from the queue Music Assistant last pushed
 *
 * The game's id is still "refreng", from the game it took the place of (owner, 2026-12-30): the
 * parents' ticks and the pad it lies on are the same.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { positionOf, sameUri } from "../ma/position.ts";
import { body, json } from "./http.ts";
import { heartsOf, isHis, preparedSongs, setAway, setHeart, shelfOf } from "./sangShelf.ts";
import { load as loadSettings } from "./settings.ts";
import { syngeEnabled, syngeRefreng } from "./synge.ts";

/** A jump over a long rest lands this long before the next line. */
const RUN_UP_S = 4;

function isOn(db: DatabaseSync, profileId: string): boolean {
  if (!isHis(profileId)) return syngeEnabled(db, profileId) && syngeRefreng(db, profileId);
  const s = loadSettings(db);
  return s.studioEnabled && s.studioGames.includes("refreng");
}
const cover = (id: string | null, size: number) => (id ? `/imageproxy/${id}?size=${size}&fmt=webp` : null);

export interface SangCtx {
  db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string;
  player: () => string;
  ma: () => Promise<Pick<MassClient, "command" | "queue"> | null>;
  /** This one recording on the child's speaker, at the volume it has. */
  play: (uri: string) => Promise<unknown>;
}

export const isSangRoute = (route: string): boolean => route === "/api/sang" || route.startsWith("/api/sang/");

/** The child's page. A 404 unless it is on. */
export async function handleSang(c: SangCtx): Promise<void> {
  const { db, req, res, route, method, profileId } = c;
  if (!isOn(db, profileId)) return json(res, 404, { ok: false });
  const songs = shelfOf(db, profileId);
  if (route === "/api/sang" && method === "GET") {
    const hearts = heartsOf(db, profileId);
    return json(res, 200, { songs: songs.map((s) => ({ id: s.id, title: s.title, artist: s.artist, cover: cover(s.cover, 512), group: s.group ?? null, heart: hearts.has(s.id) })) });
  }
  if (route === "/api/sang/heart" && method === "POST") {
    const p = await body(req), s = songs.find((x) => x.id === p.id);
    if (!s) return json(res, 404, { ok: false });
    if (typeof p.on !== "boolean") return json(res, 400, { ok: false });
    setHeart(db, profileId, s.id, p.on);
    return json(res, 200, { ok: true });
  }
  if (route === "/api/sang/song" && method === "GET") {
    const id = new URL(req.url ?? "/", "http://x").searchParams.get("id"), s = songs.find((x) => x.id === id);
    return s ? json(res, 200, { id: s.id, duration: s.duration, lines: s.lines }) : json(res, 404, { ok: false });
  }
  const out = c.player(), client = out ? await c.ma() : null, p = client ? positionOf(client.queue(out), Date.now() / 1000) : null;
  const on = p && songs.find((x) => sameUri(x.uri, p.trackUri));
  if (route === "/api/sang/now" && method === "GET") {
    return json(res, 200, { now: p ? { playing: p.playing, elapsed: Math.round(p.elapsedSec * 1000) / 1000, id: on?.id ?? null } : null });
  }
  if (route === "/api/sang/play" && method === "POST") {
    const id = (await body(req)).id, s = songs.find((x) => x.id === id);
    if (!s) return json(res, 404, { ok: false });
    if (!client) return json(res, 503, { ok: false });
    try { await c.play(s.uri); return json(res, 200, { ok: true }); }
    catch (e) { console.error(`[sang] play: ${(e as Error).message}`); return json(res, 502, { ok: false }); }
  }
  // Over a long rest, to just before the next line. The place is worked out here: the page only says "on".
  if (route === "/api/sang/skip" && method === "POST") {
    const next = p && on ? on.lines.find((l) => l.t > p.elapsedSec) : null, to = next ? next.t - RUN_UP_S : 0;
    if (!client || !p || to < p.elapsedSec + 2) return json(res, 200, { ok: false });
    try { await client.command("player_queues/seek", { queue_id: out, position: Math.floor(to) }); return json(res, 200, { ok: true, to: Math.floor(to) }); }
    catch (e) { console.error(`[sang] skip: ${(e as Error).message}`); return json(res, 200, { ok: false }); }
  }
  return json(res, 404, { ok: false });
}

/** /admin: every prepared song, and which of them this child has. */
export async function handleSangAdmin(c: Pick<SangCtx, "db" | "req" | "res" | "method" | "profileId">): Promise<void> {
  const { db, req, res, method, profileId } = c, all = preparedSongs();
  if (method === "PUT") {
    const p = await body(req), id = String(p.id ?? "");
    if (typeof p.on !== "boolean" || !all.some((s) => s.id === id)) return json(res, 400, { ok: false, error: "id, on" });
    setAway(db, profileId, id, !p.on);
  } else if (method !== "GET") return json(res, 405, { ok: false, error: "GET or PUT" });
  const on = new Set(shelfOf(db, profileId, all).map((s) => s.id));
  return json(res, 200, { ok: true, songs: all.map((s) => ({ id: s.id, title: s.title, artist: s.artist, on: on.has(s.id) })) });
}
