/**
 * `/api/lists`: her own lists of songs (store/songLists.ts), as her page asks for them. Every answer is all of
 * them. Playing one goes through `/api/speaker/play` with `list` (app.ts), by the same gate, lane and loudness as a record.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { MAX_LISTS, MAX_SONGS, createList, putSong, removeList, renameList, songLists, songUp } from "../store/songLists.ts";
import { shelfName } from "../store/wallShelves.ts";
import { body, json } from "./http.ts";

const POSTS = ["", "/rename", "/remove", "/song", "/up"].map((x) => `/api/lists${x}`);
export const isListRoute = (route: string): boolean => POSTS.includes(route);

export async function handleSongLists(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string }): Promise<void> {
  const { db, req, res, route, method, profileId } = c;
  const now = () => ({ lists: songLists(db, profileId), max: MAX_LISTS, maxSongs: MAX_SONGS });
  if (method === "GET" && route === "/api/lists") { json(res, 200, now()); return; }
  if (method !== "POST") { json(res, 405, { ok: false }); return; }
  const p = await body(req);
  if (route === "/api/lists") {
    const made = createList(db, profileId, p.name);
    if (!made.ok) { json(res, made.error === "full" ? 409 : 400, { ok: false, reason: made.error, ...now() }); return; }
    // Made for a song: it goes in at once.
    if (p.song) putSong(db, profileId, made.id, p.song, true);
    json(res, 200, { ok: true, id: made.id, ...now() });
    return;
  }
  if (route === "/api/lists/rename" && !shelfName(p.name)) { json(res, 400, { ok: false, reason: "name", ...now() }); return; }
  const ok = route === "/api/lists/rename" ? renameList(db, profileId, p.id, p.name)
    : route === "/api/lists/remove" ? removeList(db, profileId, p.id)
    : route === "/api/lists/up" ? songUp(db, profileId, p.id, p.song)
    : putSong(db, profileId, p.id, p.song, p.on === true);
  json(res, 200, { ok, ...now() });
}
