/**
 * The child's own lights (roomLight.ts), on both kiosks:
 *
 *   GET  /api/light          the lights as they are now
 *   POST /api/light          one press; the answer is the lights afterwards
 *   GET  /api/room?v=        the drawing of the child's own room (rooms.ts), while the parent has it on
 *
 * Her wall has all of it. His crate has the drawing and nothing else, so for him both are 404 until the
 * parent has turned the room on, as the games room is (gamesRoutes.ts), and only the lamps and the one
 * button can be pressed. Each asks for its own profile, so neither kiosk reaches the other's room.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Profile } from "../store/profiles.ts";
import { homeFor } from "./home.ts";
import { body, json } from "./http.ts";
import { CRATE_ACTIONS, parseAction, type RoomLight } from "./roomLight.ts";
import type { Drawing, Rooms } from "./rooms.ts";

export const isLightRoute = (route: string): boolean => route === "/api/light" || route === "/api/room";

/** The drawing goes into the page. Opened by itself it is a document of its own, and may run and fetch nothing. */
export function sendDrawing(res: ServerResponse, d: Drawing): void {
  res.writeHead(200, {
    "content-type": "image/svg+xml; charset=utf-8", "cache-control": "private, max-age=31536000, immutable",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox", "x-content-type-options": "nosniff",
  });
  res.end(d.svg);
}

export interface LightCtx { req: IncomingMessage; res: ServerResponse; route: string; method: string; profile: Profile; light: RoomLight; rooms: Rooms }

/** true when the request was one of these routes and has been answered. */
export async function handleLight(c: LightCtx): Promise<boolean> {
  const { req, res, route, method, profile } = c;
  if (!isLightRoute(route) || (method !== "GET" && !(method === "POST" && route === "/api/light"))) return false;
  const wall = homeFor(profile) === "veggen";

  if (route === "/api/room") {
    const drawing = (await c.light.view(profile.id)).room ? c.rooms.of(profile.id) : null;
    if (!drawing) { json(res, 404, { ok: false, error: "no room" }); return true; }
    sendDrawing(res, drawing);
    return true;
  }

  const view = method === "GET" || !wall ? await c.light.view(profile.id) : null;
  if (!wall && !view!.room) { json(res, 404, { ok: false, error: "no room" }); return true; }
  if (method === "GET") { json(res, 200, view); return true; }
  // A refusal (Lysstyring off, Fest not allowed, no light) is a 200 with `refused`: the page just shows
  // the light as it is, it never shows a child an error.
  const a = parseAction(await body(req));
  if (!a || (!wall && !CRATE_ACTIONS.has(a.do))) { json(res, 400, { ok: false, error: "unknown light action" }); return true; }
  const r = await c.light.act(profile.id, a);
  json(res, 200, { ok: r.ok, ...(r.refused ? { refused: r.refused } : {}), ...r.view });
  return true;
}
