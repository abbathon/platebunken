/**
 * The games room's routes (PROTOTYPE), called from one line in app.ts like videoRoutes.ts. The games
 * come from RomM (romm.ts); the playing is our own page (docs/plans/2026-12-25-own-player.md).
 *
 * The child's side, for a profile whose `gamesEnabled` a parent switched on (default off: 404 for
 * every route below until then, and 404 too while RomM is not configured):
 *   GET /api/games              { games }: the ones that will start and the parent has given this child, each
 *                               with when they last played it, a picture of where they were, and the mark
 *                               for two. Never the token.
 *   GET /api/games/<id>         { game, core, ext, saved, words }: what the play page needs. `words`: she reads, he doesn't
 *   GET /api/games/<id>/save    where this child was, as the page packed it; `x-core` made it. 204: nowhere yet
 *   PUT /api/games/<id>/save    `x-core`, and the bytes; `x-picture` of them, first, are a small webp
 *   GET /games/picture/<id>     that picture, for this child's own shelf
 *   GET /games/cover/<id>       a game's cover, piped from RomM
 *   GET /games/rom/<id>         the game's file, piped from RomM
 *   GET /games/emu/<name>       the emulator's files, piped from RomM, by a short list of names
 *   GET /games/play?rom=<id>    the play page (games.html). It reaches this server and nothing else.
 *                               A child is sent here, so it never answers in code: with the switch
 *                               off it is the way back.
 *
 * The parent's side, behind /admin's login like every /api/review route:
 *   GET /api/review/games                   is RomM set, what it last answered, its games, each profile's choices
 *   PUT /api/review/games { profile, enabled }               the switch
 *   PUT /api/review/games { profile, game, shown?, two? }    one tick, on or off, for that game alone
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { listProfiles, type Profile } from "../store/profiles.ts";
import { PICTURE_MAX_BYTES, SAVE_MAX_BYTES, gamePicture, gamePlaces, gameSave, isWebp, keepGame } from "../store/gameSaves.ts";
import { backTo } from "../ui/src/games/hold.ts";
import { body, json, rawBody } from "./http.ts";
import { asleepNow } from "./bedtime.ts";
import { homeFor } from "./home.ts";
import { gameIds, load, save as saveSettings } from "./settings.ts";
import type { Romm } from "./romm.ts";

export const isGamesChildRoute = (route: string): boolean =>
  route === "/api/games" || route.startsWith("/api/games/") || route.startsWith("/games/") || route === "/games.html";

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

/**
 * The play page runs somebody else's code (the emulator) on a child's screen. It may compile wasm and
 * talk to this server; it may not evaluate text, load anything from elsewhere, or be framed.
 */
export const PLAY_POLICY = [
  "default-src 'none'", "script-src 'self' blob: 'wasm-unsafe-eval'", "worker-src 'self'", "connect-src 'self' blob:",
  "img-src 'self' blob: data:", "style-src 'self'", "font-src 'self'", "base-uri 'self'", "form-action 'none'", "frame-ancestors 'none'",
].join("; ");

export async function handleGames(c: GamesCtx): Promise<boolean> {
  const { db, req, res, route, method, profile, romm } = c;

  if (isGamesChildRoute(route)) {
    const q = () => new URL(req.url ?? "/", "http://x").searchParams;
    const mine = load(db, profile.id);
    /** His, by the parent's list. A game that is not there for one child may be there for the other. */
    const has = (id: number) => !mine.gamesShown || mine.gamesShown.includes(id);
    if (!romm || !mine.gamesEnabled) {
      if (route === "/games/play" && method === "GET") return res.writeHead(302, { location: backTo(q().get("back")) }).end(), true;
      return json(res, 404, { ok: false, error: "not found" }), true;
    }
    const save = /^\/api\/games\/(\d{1,9})\/save$/.exec(route);
    if (method !== "GET" && method !== "HEAD" && !(save && method === "PUT")) return json(res, 405, { ok: false, error: "GET" }), true;

    if (route === "/api/games") {
      const games = await romm.list();
      if (!games) return json(res, 502, { ok: false, error: "RomM did not answer" }), true;
      const places = gamePlaces(db, profile.id);
      return json(res, 200, { games: games.filter((g) => has(g.id)).map((g) => {
        const at = places.get(g.id);
        return { ...g, played: at?.savedAt ?? null, picture: at?.picture ? `/games/picture/${g.id}?v=${Date.parse(at.savedAt)}` : null, two: mine.gamesForTwo.includes(g.id) };
      }) }), true;
    }
    const pm = /^\/games\/picture\/(\d{1,9})$/.exec(route);
    if (pm) {
      const pic = gamePicture(db, profile.id, Number(pm[1]));
      if (!pic) return json(res, 404, { error: "no picture" }), true;
      res.writeHead(200, { "content-type": "image/webp", "content-length": pic.length, "x-content-type-options": "nosniff", "cache-control": "private, max-age=604800" }).end(pic);
      return true;
    }
    const cm = /^\/games\/cover\/(\d{1,9})$/.exec(route);
    if (cm) return await romm.serveCover(res, Number(cm[1])), true;
    const rm = /^\/games\/rom\/(\d{1,9})$/.exec(route);
    if (rm) return has(Number(rm[1])) ? await romm.serveGame(res, Number(rm[1])) : json(res, 404, { error: "not in the collection" }), true;
    const em = /^\/games\/emu\/([a-z0-9_]{1,40}\.(?:js|data))$/.exec(route);
    if (em) return await romm.serveEmulator(res, em[1]!), true;

    const gm = /^\/api\/games\/(\d{1,9})$/.exec(route);
    if (gm) {
      const p = has(Number(gm[1])) ? await romm.playing(Number(gm[1])) : null;
      if (!p) return json(res, 404, { ok: false, error: "not in the collection" }), true;
      return json(res, 200, { ...p, saved: gameSave(db, profile.id, p.game.id)?.savedAt ?? null, words: homeFor(profile) === "veggen" }), true;
    }
    if (save) {
      const id = Number(save[1]);
      if (method !== "PUT") {
        const s = gameSave(db, profile.id, id);
        res.setHeader("cache-control", "no-store");
        if (!s) return res.writeHead(204).end(), true;
        return res.writeHead(200, { "content-type": "application/octet-stream", "content-length": s.data.length, "x-core": s.core }).end(s.data), true;
      }
      const core = String(req.headers["x-core"] ?? "");
      if (!/^[a-z0-9_]{1,40}-[0-9a-f]{8}$/.test(core)) return json(res, 400, { ok: false, error: "x-core" }), true;
      // A place is only kept for a game that is there to come back to.
      if (!has(id) || !await romm.playing(id)) return json(res, 404, { ok: false, error: "not in the collection" }), true;
      const data = await rawBody(req, SAVE_MAX_BYTES);
      if (!data) return json(res, 413, { ok: false, error: "too big" }), true;
      const n = Number(req.headers["x-picture"] ?? 0);
      if (!Number.isInteger(n) || n < 0 || n > PICTURE_MAX_BYTES || data.length <= n) return json(res, 400, { ok: false, error: "empty, or x-picture" }), true;
      const picture = data.subarray(0, n);
      keepGame(db, profile.id, id, { core, data: data.subarray(n), picture: isWebp(picture) ? picture : null });
      return json(res, 200, { ok: true }), true;
    }

    if (route === "/games/play") {
      // Bedtime: no game begins. One that is on keeps its place and goes home by itself (play.ts).
      if (asleepNow(db, profile.id)) return res.writeHead(302, { location: backTo(q().get("back")) }).end(), true;
      // The page itself finds out whether the game is there: a child gets a picture, never an error in code.
      res.setHeader("content-security-policy", PLAY_POLICY);
      if (await c.serveStatic("/games.html", res)) return true;
      res.removeHeader("content-security-policy");
      return json(res, 404, { ok: false, error: "not built" }), true;
    }
    return json(res, 404, { ok: false, error: "not found" }), true;
  }

  if (route !== "/api/review/games") return false;
  const profiles = () => listProfiles(db).map((p) => ({
    id: p.id, label: p.label, home: homeFor(p), enabled: load(db, p.id).gamesEnabled,
    shown: load(db, p.id).gamesShown, two: load(db, p.id).gamesForTwo,
  }));
  const answer = async () => ({ ok: true, configured: !!romm, romm: romm?.status() ?? null, games: (await romm?.list() ?? []).map((g) => ({ id: g.id, name: g.name, platform: g.platform, platformName: g.platformName })), profiles: profiles() });
  if (method === "GET") {
    if (romm) await romm.list(true);
    return json(res, 200, await answer()), true;
  }
  if (method === "PUT") {
    const p = await body(req, 32 * 1024);
    /*
     * One tick at a time, never the whole list: the page draws only the games whose file is there, so a
     * list made from its boxes brought back a game hidden while its file was away, and so did a tab
     * another phone had moved on from (review N5). A list comes from a page older than this.
     */
    if (Array.isArray(p.two) || Array.isArray(p.shown) || (p.shown === null && !("game" in p))) {
      return json(res, 409, { ok: false, error: "Denne siden er fra før siste oppdatering. Last den på nytt, og prøv igjen." }), true;
    }
    const id = gameIds([p.game])![0];
    const bad = (k: string) => k in p && typeof p[k] !== "boolean";
    if (typeof p.profile !== "string" || bad("enabled") || bad("shown") || bad("two") || !("enabled" in p || (id && ("shown" in p || "two" in p)))) {
      return json(res, 400, { ok: false, error: "profile, and enabled, or game with shown or two" }), true;
    }
    if (!listProfiles(db).some((x) => x.id === p.profile)) return json(res, 404, { ok: false, error: "unknown profile" }), true;
    // null is every game, also those that come later. The first one taken away makes it a list, and it
    // stays a list: only the parent knows what was hidden on purpose.
    const all = p.shown === false && !load(db, p.profile).gamesShown ? await romm?.list() ?? null : null;
    const mine = load(db, p.profile), from = mine.gamesShown ?? all?.map((g) => g.id) ?? null;
    if (p.shown === false && !from) return json(res, 502, { ok: false, error: "RomM svarer ikke, så lista over spill er ukjent nå." }), true;
    const put = (list: number[], on: unknown) => (on ? [...new Set([...list, id!])] : list.filter((x) => x !== id));
    saveSettings(db, {
      ...("enabled" in p ? { gamesEnabled: p.enabled as boolean } : {}),
      ...("shown" in p && from ? { gamesShown: put(from, p.shown) } : {}),
      ...("two" in p ? { gamesForTwo: put(mine.gamesForTwo, p.two) } : {}),
    }, p.profile);
    return json(res, 200, await answer()), true;
  }
  return json(res, 405, { ok: false, error: "GET or PUT" }), true;
}
