/**
 * The games room's routes (PROTOTYPE, branch prototype/games-room), called from one line in app.ts
 * like videoRoutes.ts. The games come from RomM (romm.ts).
 *
 * The child's side, for a profile whose `gamesEnabled` a parent switched on (default off: 404 for
 * every route below until then, and 404 too while RomM is not configured):
 *   GET /api/games              { games, player }: the collection's games, and RomM's player URL
 *                               with `{id}` in it. Never the token.
 *   GET /games/cover/<id>       a game's cover, piped from RomM
 *   GET /games/play?rom=<id>    the play page (games.html), the ONLY page that is cross-origin
 *                               isolated: COOP same-origin + COEP require-corp, so that RomM's
 *                               player framed in it is isolated too (SharedArrayBuffer for the
 *                               emulator cores). The crate and the wall stay without COEP: they
 *                               load covers from other origins.
 *
 * The parent's side, behind /admin's login like every /api/review route:
 *   GET /api/review/games                   is RomM set, what it last answered, each profile's switch
 *   PUT /api/review/games { profile, enabled }
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { listProfiles, type Profile } from "../store/profiles.ts";
import { body, json } from "./http.ts";
import { homeFor } from "./home.ts";
import { load, save } from "./settings.ts";
import type { Romm } from "./romm.ts";

export const isGamesChildRoute = (route: string): boolean =>
  route === "/api/games" || route.startsWith("/games/") || route === "/games.html";

export interface GamesCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  romm: Romm | null;
  serveStatic(path: string, res: ServerResponse): Promise<boolean>;
}

/** The headers that make the play page, and so RomM's player inside it, cross-origin isolated. */
export const ISOLATION_HEADERS: Readonly<Record<string, string>> = {
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
};

export async function handleGames(c: GamesCtx): Promise<boolean> {
  const { db, req, res, route, method, profile, romm } = c;

  if (isGamesChildRoute(route)) {
    if (!romm || !load(db, profile.id).gamesEnabled) return json(res, 404, { ok: false, error: "not found" }), true;
    if (method !== "GET" && method !== "HEAD") return json(res, 405, { ok: false, error: "GET" }), true;

    if (route === "/api/games") {
      const games = await romm.list();
      if (!games) return json(res, 502, { ok: false, error: "RomM did not answer" }), true;
      return json(res, 200, { games, player: romm.playerUrl(0).replace(/\/0\/ejs$/, "/{id}/ejs") }), true;
    }
    const cm = /^\/games\/cover\/(\d{1,9})$/.exec(route);
    if (cm) return await romm.serveCover(res, Number(cm[1])), true;

    if (route === "/games/play") {
      const id = Number(new URL(req.url ?? "/", "http://x").searchParams.get("rom"));
      await romm.list();
      if (!Number.isInteger(id) || !romm.has(id)) return json(res, 404, { ok: false, error: "not in the collection" }), true;
      for (const [k, v] of Object.entries(ISOLATION_HEADERS)) res.setHeader(k, v);
      // Its own page may not be framed by anyone else.
      res.setHeader("content-security-policy", `frame-ancestors 'none'; frame-src ${romm.publicOrigin()}`);
      if (await c.serveStatic("/games.html", res)) return true;
      for (const k of [...Object.keys(ISOLATION_HEADERS), "content-security-policy"]) res.removeHeader(k);
      return json(res, 404, { ok: false, error: "not built" }), true;
    }
    // /games.html by its own name is not a way in: only /games/play sends the isolation headers.
    return json(res, 404, { ok: false, error: "not found" }), true;
  }

  if (route !== "/api/review/games") return false;
  const profiles = () => listProfiles(db).map((p) => ({
    id: p.id, label: p.label, home: homeFor(p), enabled: load(db, p.id).gamesEnabled,
  }));
  if (method === "GET") {
    if (romm) await romm.list();
    return json(res, 200, { ok: true, configured: !!romm, romm: romm?.status() ?? null, profiles: profiles() }), true;
  }
  if (method === "PUT") {
    const p = await body(req);
    if (typeof p.enabled !== "boolean" || typeof p.profile !== "string") {
      return json(res, 400, { ok: false, error: "profile and enabled: true or false" }), true;
    }
    if (!listProfiles(db).some((x) => x.id === p.profile)) return json(res, 404, { ok: false, error: "unknown profile" }), true;
    save(db, { gamesEnabled: p.enabled }, p.profile);
    return json(res, 200, { ok: true, configured: !!romm, romm: romm?.status() ?? null, profiles: profiles() }), true;
  }
  return json(res, 405, { ok: false, error: "GET or PUT" }), true;
}
