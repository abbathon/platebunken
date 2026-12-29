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
import { AWAY_HEADER, PAGE_HEADER, clientOf, notePage } from "./pageSeen.ts";
import { load, save } from "./settings.ts";
import { bedtimeOf, nightOf, press, exceptionOf, type Night, type ExceptionPress } from "../store/bedtime.ts";

export * from "../store/bedtime.ts";

/** How it is for this child now: the hours, and tonight's exception before them. */
export function nightNow(db: DatabaseSync, profileId: string, at = new Date()): Night {
  const s = load(db, profileId);
  return nightOf(s.bedtime, at, s.bedtimeTonight);
}
export const asleepNow = (db: DatabaseSync, profileId: string, at = new Date()): boolean => nightNow(db, profileId, at).asleep;

/** "Lenger i kveld", "Sov nå" or "Vanlig leggetid". False when there was nothing to change. */
export function pressTonight(db: DatabaseSync, profileId: string, action: ExceptionPress, at = new Date()): boolean {
  const s = load(db, profileId), next = press(action, s.bedtime, exceptionOf(s.bedtimeTonight, at), at);
  if (next === undefined) return false;
  save(db, { bedtimeTonight: next }, profileId);
  return true;
}

/** `GET /api/bedtime` for the kiosk; `GET` and `PUT /api/review/bedtime { bedtime }` for the parent. True when it answered. */
export async function handleBedtime(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profile: Profile }): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (route === "/api/bedtime" && method === "GET") {
    res.setHeader("cache-control", "no-store");
    // Every page of a kiosk asks this three times a minute, so it is also how the server knows the page is alive.
    notePage(clientOf(req), req.headers[PAGE_HEADER], Date.now(), req.headers[AWAY_HEADER]);
    // `hours`: the rule itself, for the tablet to go by when it is away (veggen/tablet.ts).
    const { bedtime: hours, bedtimeTonight } = load(db, profile.id);
    return json(res, 200, { ...nightNow(db, profile.id), hours, tonight: exceptionOf(bedtimeTonight) }), true;
  }
  if (route !== "/api/review/bedtime" || (method !== "GET" && method !== "PUT")) return false;
  if (method === "PUT") {
    const p = await body(req), b = bedtimeOf(p.bedtime);
    if (p.bedtime !== null && !b) return json(res, 400, { ok: false, error: "bedtime: { from, until, starts } or null" }), true;
    // New hours are the parent's last word: tonight's exception was made from the old ones.
    save(db, { bedtime: b, bedtimeTonight: null }, profile.id);
  }
  const { bedtime, bedtimeTonight } = load(db, profile.id);
  return json(res, 200, { ok: true, bedtime, tonight: exceptionOf(bedtimeTonight), now: nightNow(db, profile.id) }), true;
}
