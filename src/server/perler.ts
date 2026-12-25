/**
 * Perlekoden's shelf (store/perler.ts), for her home only (herRoutes.ts) and only while a parent
 * has the game on (store/newGames.ts). Every answer carries the shelf as it now is.
 *
 *   GET  /api/perler           { items, max, colours }
 *   POST /api/perler           { lines, name? } a new one · { id, lines?, name? } one that is there
 *   POST /api/perler/remove    { id }
 *   POST /api/perler/back      the one taken away last
 *   POST /api/perler/colours   { colours } the colours of beads she has
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { newGamesOn } from "../store/newGames.ts";
import { beadColours, keepPattern, MAX_PATTERNS, patterns, putBack, removePattern, setBeadColours } from "../store/perler.ts";
import { body, json } from "./http.ts";

export const isPerlerRoute = (route: string): boolean => route === "/api/perler" || route.startsWith("/api/perler/");

export async function handlePerler(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string }): Promise<void> {
  const { db, req, res, route, method, profileId } = c;
  if (!newGamesOn(db, profileId).includes("perlekoden")) return json(res, 404, { ok: false, error: "Perlekoden is off" });
  const now = () => ({ items: patterns(db, profileId), max: MAX_PATTERNS, colours: beadColours(db, profileId) });

  if (route === "/api/perler" && method === "GET") return json(res, 200, now());
  if (method === "POST") {
    const p = (await body(req)) ?? {}; // "null" is JSON too
    if (route === "/api/perler") {
      const kept = keepPattern(db, profileId, p);
      if (!kept.ok) return json(res, kept.error === "full" ? 409 : kept.error === "unknown" ? 404 : 400, { ok: false, reason: kept.error, ...now() });
      return json(res, 200, { ok: true, id: kept.id, ...now() });
    }
    if (route === "/api/perler/remove") return json(res, 200, { ok: removePattern(db, profileId, p.id), ...now() });
    if (route === "/api/perler/back") { const id = putBack(db, profileId); return json(res, 200, { ok: id !== null, id, ...now() }); }
    if (route === "/api/perler/colours") {
      const ok = setBeadColours(db, profileId, p.colours);
      return json(res, ok ? 200 : 400, { ok, ...(ok ? {} : { reason: "colours" }), ...now() });
    }
  }
  json(res, 404, { ok: false, error: "not found" });
}
