/**
 * «Steder vi kjenner»: up to five places the family knows, on the map of Norway in Verden rundt
 * (ui/src/veggen/norge/). A parent chooses them for each child in /admin, with a few lines of the family's own.
 *
 * They say where a family lives and goes. So they are only ever in the database: never in the code, a test, a
 * picture or a log, and /api/settings, which carries all of a child's settings, does not have them either.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings, type Profile } from "../store/profiles.ts";
import { newGamesOn } from "../store/newGames.ts";
import { body, json } from "./http.ts";
import { verdenEnabled } from "./world.ts";

export const MAX_PLACES = 5;
/** As much as the card has room for. */
export const LINE_MAX = { n: 16, land: 80, folk: 80, navn: 80, eget: 100 } as const;
const KEY = "steder", LINES = ["land", "folk", "navn", "eget"] as const;

/** `p`: [lon, lat]. */
export interface Place { n: string; p: [number, number]; land?: string; folk?: string; navn?: string; eget?: string }

const line = (v: unknown, max: number): string | null => { const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v === undefined || v === null ? "" : null; return s === null || s.length > max ? null : s; };

/** The whole list, or null when anything in it is wrong: half a list is not saved. On the mainland's map: Svalbard is not on it. */
export function placesOf(v: unknown): Place[] | null {
  if (!Array.isArray(v) || v.length > MAX_PLACES) return null;
  const out: Place[] = [];
  for (const x of v as Record<string, unknown>[]) {
    const n = line(x?.n, LINE_MAX.n), p = x?.p;
    if (!n || !Array.isArray(p) || p.length !== 2 || !p.every((c) => typeof c === "number" && Number.isFinite(c))) return null;
    const [lon, lat] = p as [number, number];
    if (lon < 4 || lon > 31.5 || lat < 57.8 || lat > 71.4 || out.some((o) => o.n.toLocaleLowerCase("nb") === n.toLocaleLowerCase("nb"))) return null;
    const place: Place = { n, p: [Math.round(lon * 1e4) / 1e4, Math.round(lat * 1e4) / 1e4] };
    for (const k of LINES) { const s = line(x[k], LINE_MAX[k]); if (s === null) return null; if (s) place[k] = s; }
    out.push(place);
  }
  return out;
}
export const placesFor = (db: DatabaseSync, profileId: string): Place[] => placesOf(profileSettings(db, profileId)[KEY]) ?? [];

/** `GET /api/steder` for her page; `GET` and `PUT /api/review/steder { places }` for the parent. True when it answered. */
export async function handlePlaces(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profile: Profile }): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (route === "/api/steder" && method === "GET") {
    res.setHeader("cache-control", "no-store");
    // Only a child whose map is on has them to show.
    const on = newGamesOn(db, profile.id), shown = verdenEnabled(db, profile.id) && on.includes("kloden") && on.includes("norge");
    return json(res, shown ? 200 : 404, shown ? { places: placesFor(db, profile.id) } : { ok: false, error: "the map of Norway is off" }), true;
  }
  if (route !== "/api/review/steder" || (method !== "GET" && method !== "PUT")) return false;
  if (method === "PUT") {
    const places = placesOf((await body(req)).places);
    if (!places) return json(res, 400, { ok: false, error: `places: up to ${MAX_PLACES} of { n, p: [lon, lat] } in Norway, each name once` }), true;
    setProfileSettings(db, profile.id, { [KEY]: places });
  }
  return json(res, 200, { ok: true, places: placesFor(db, profile.id), max: MAX_PLACES, lines: LINE_MAX }), true;
}
