/**
 * Bedtime (owner, 2026-12-25): from a time in the evening until a time in the morning everything on a
 * kiosk sleeps but the music. The parent sets it for each child in /admin, with the day it begins, so
 * that a holiday has no limits and the bedtime comes back by itself afterwards. None is set from the start.
 *
 * The server decides, by its own clock, and the pages ask (`GET /api/bedtime`). They close what is open
 * and say so (his: main.ts; hers: veggen/main.ts; a game: games/play.ts). The server itself lets no video
 * and no game begin. What is music stays: the records, the wall, the shop, the alarm and the light.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { Profile } from "../store/profiles.ts";
import { body, json } from "./http.ts";
import { PAGE_HEADER, clientOf, notePage } from "./pageSeen.ts";
import { load, save } from "./settings.ts";
import { bedtimeOf, nightOf } from "../store/bedtime.ts";

export * from "../store/bedtime.ts";

export const asleepNow = (db: DatabaseSync, profileId: string, at = new Date()): boolean => nightOf(load(db, profileId).bedtime, at).asleep;

/** `GET /api/bedtime` for the kiosk; `GET` and `PUT /api/review/bedtime { bedtime }` for the parent. True when it answered. */
export async function handleBedtime(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profile: Profile }): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (route === "/api/bedtime" && method === "GET") {
    res.setHeader("cache-control", "no-store");
    // Every page of a kiosk asks this three times a minute, so it is also how the server knows the page is alive.
    notePage(clientOf(req), req.headers[PAGE_HEADER]);
    // `hours`: the rule itself, for the tablet to go by when it is away (veggen/tablet.ts).
    const hours = load(db, profile.id).bedtime;
    return json(res, 200, { ...nightOf(hours), hours }), true;
  }
  if (route !== "/api/review/bedtime" || (method !== "GET" && method !== "PUT")) return false;
  if (method === "PUT") {
    const p = await body(req), b = bedtimeOf(p.bedtime);
    if (p.bedtime !== null && !b) return json(res, 400, { ok: false, error: "bedtime: { from, until, starts } or null" }), true;
    save(db, { bedtime: b }, profile.id);
  }
  const bedtime = load(db, profile.id).bedtime;
  return json(res, 200, { ok: true, bedtime, now: nightOf(bedtime) }), true;
}
