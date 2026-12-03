/**
 * What she can do on her wall (Veggen) beyond playing and pinning: take a record down, step
 * back in a story, the sleep timer, her own shelves, sending a record to her brother's review
 * queue, and having a title read aloud.
 *
 * Their own file, called from one line in app.ts, so the routes that defend the approval gate
 * stay where they were. The rule for every route here: **her home only**. A profile that does
 * not get Veggen (home.ts) is answered 403 before anything is read or changed, so none of this
 * is a new door on her brother's kiosk.
 *
 * As everywhere on her wall, a refusal is quiet: the page shows her nothing it was not asked
 * to say, and the device never asks her a question.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { blockList } from "../store/blocks.ts";
import { crateAlphabetical, getAlbum, withdraw } from "../store/crate.ts";
import { getProfile, profileSettings, setProfileSettings, type Profile } from "../store/profiles.ts";
import { localDay } from "../store/stats.ts";
import { MAX_WALL_SHELVES, createWallShelf, placeOnShelf, removeWallShelf, renameWallShelf, shelfName, wallShelves } from "../store/wallShelves.ts";
import { config } from "./config.ts";
import { policyFor } from "./gate.ts";
import { requestAlbum } from "./manualAdd.ts";
import { artistAlbums } from "./openSearch.ts";
import { homeFor } from "./home.ts";
import { body, json } from "./http.ts";
import type { SleepRunner } from "./sleepRunner.ts";

/** The routes of this file that are not already under a child prefix app.ts knows (`surfaceOf`). */
export const isHerRoute = (route: string): boolean =>
  route === "/api/unpin" || route === "/api/search/artist" || route === "/api/send-to-brother" || route === "/api/wall-shelves" || route.startsWith("/api/wall-shelves/");

/** How many records she may send to her brother's review queue in a day. */
export const SENDS_PER_DAY = 3;
const SENT_KEY = "sentToBrother";

export interface HerCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  /** Her speaker's id, or "" when none is chosen. */
  player: () => string;
  /** Her room's volume ceiling (ceiling.ts). */
  ceiling: () => number;
  /** Music Assistant, or null when it is not configured or will not answer. Never throws. */
  ma: () => Promise<(Pick<MassClient, "command" | "queue"> & Partial<Pick<MassClient, "player">>) | null>;
  /** The sleep timer's loop (sleepRunner.ts). */
  sleep: SleepRunner;
}

const MINE = new Set([
  "POST /api/unpin", "GET /api/speaker/sleep", "POST /api/speaker/sleep", "POST /api/send-to-brother",
  "GET /api/wall-shelves", "POST /api/wall-shelves", "POST /api/wall-shelves/rename", "POST /api/wall-shelves/remove",
  "POST /api/wall-shelves/place", "GET /api/search/artist",
]);

/** true when the request was one of these routes and has been answered. */
export async function handleHer(c: HerCtx): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (!MINE.has(`${method} ${route}`)) return false;
  if (homeFor(profile) !== "veggen") { json(res, 403, { ok: false, error: "only on a wall" }); return true; }

  /**
   * "Ta ned fra veggen": the store's withdraw, which the parent's /admin already uses for his
   * crate. Her position stays hers and her hearts stay on the songs, so hanging it up again
   * (`/api/pin`, which restores a withdrawn pin) gives back exactly the record she had. It
   * stays in "Hva spilte jeg?" and stays playable: taking a sleeve down is not a block.
   */
  if (route === "/api/unpin") {
    const uri = String((await body(req)).uri ?? "");
    if (!uri) { json(res, 400, { ok: false, error: "no album uri" }); return true; }
    json(res, 200, { ok: withdraw(db, profile.id, uri) });
    return true;
  }

  /**
   * "Send til lillebror": a record she thinks he would like, put in front of a parent. It is
   * the parent's own request (manualAdd.ts `requestAlbum`, which only ever calls `suggest()`)
   * made for the approval profile, so it lands in his review queue undecided and `approve()`
   * is still the only door into his crate. Only a record she may play herself can be sent,
   * and three a day: the queue is a person's ten seconds, not a mailbox.
   *
   * The count is kept in her settings under a key no route writes. The same record twice in a
   * day is one. Her brother is the default profile, and only while its gate is the approval
   * gate: with any other set-up there is nobody to send to.
   */
  if (route === "/api/send-to-brother") {
    const uri = String((await body(req)).uri ?? "");
    if (!uri) { json(res, 400, { ok: false, error: "no album uri" }); return true; }
    const brother = getProfile(db, config.profile.id);
    if (!brother || brother.gate !== "approval" || brother.id === profile.id) { json(res, 409, { ok: false, reason: "nobody" }); return true; }
    const album = getAlbum(db, uri);
    if (!policyFor(profile.gate, profile.explicitFilter).mayPlay(album, blockList(db))) {
      json(res, 403, { ok: false, error: "not allowed on this wall" });
      return true;
    }
    const today = localDay(new Date());
    const kept = profileSettings(db, profile.id)[SENT_KEY] as { day?: unknown; uris?: unknown } | undefined;
    const sent = kept?.day === today && Array.isArray(kept.uris) ? kept.uris.filter((u): u is string => typeof u === "string") : [];
    if (sent.includes(uri)) { json(res, 200, { ok: true }); return true; }
    if (sent.length >= SENDS_PER_DAY) { json(res, 429, { ok: false, reason: "cap" }); return true; }
    // requestAlbum asks MA for the number line and carries on without it; with MA away it gets none.
    const client = ((await c.ma()) ?? { albumTracks: async () => { throw new Error("Music Assistant is not reachable"); } }) as unknown as MassClient;
    const out = await requestAlbum(db, client, brother.id, album!, `Sendt fra ${profile.label}`);
    // "Already in his crate" is the one refusal left: she is told he has it, and it costs nothing.
    if (!out.ok) { json(res, 200, { ok: false, reason: "has" }); return true; }
    setProfileSettings(db, profile.id, { [SENT_KEY]: { day: today, uris: [...sent, uri] } });
    json(res, 200, { ok: true });
    return true;
  }

  /**
   * Enter on an artist in her search: that artist's albums, through the same gate as any
   * search result (openSearch.ts `artistAlbums`). Only for an artist this profile was shown;
   * empty, never an error, for anything else or when MA cannot say.
   */
  if (route === "/api/search/artist") {
    const uri = new URL(req.url ?? "/", "http://localhost").searchParams.get("uri") ?? "";
    const client = profile.search && uri ? await c.ma() : null;
    if (!client) { json(res, 200, { results: [] }); return true; }
    try {
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      json(res, 200, { results: await artistAlbums(db, client, profile.id, policyFor(profile.gate, profile.explicitFilter), uri, pinned) });
    } catch (e) {
      console.error(`[search] artist: ${(e as Error).message}`);
      json(res, 200, { results: [] });
    }
    return true;
  }

  /**
   * Her own shelves (store/wallShelves.ts): rows she names under her wall. Every answer carries
   * the shelves as they now are, so the page draws from one place. A name she typed is
   * validated here (`shelfName`) and escaped on the page; a record goes on a shelf only while
   * it hangs on her wall, so a shelf is never a second way to pin.
   */
  if (route.startsWith("/api/wall-shelves")) {
    const now = () => ({ shelves: wallShelves(db, profile.id), max: MAX_WALL_SHELVES });
    if (method === "GET") { json(res, 200, now()); return true; }
    const p = await body(req);
    if (route === "/api/wall-shelves") {
      const made = createWallShelf(db, profile.id, p.name);
      if (!made.ok) json(res, made.error === "full" ? 409 : 400, { ok: false, reason: made.error, ...now() });
      else json(res, 200, { ok: true, id: made.id, ...now() });
      return true;
    }
    const id = Number(p.id);
    if (route === "/api/wall-shelves/rename") {
      if (!shelfName(p.name)) { json(res, 400, { ok: false, reason: "name", ...now() }); return true; }
      json(res, 200, { ok: renameWallShelf(db, profile.id, id, p.name), ...now() });
      return true;
    }
    if (route === "/api/wall-shelves/remove") {
      json(res, 200, { ok: removeWallShelf(db, profile.id, id), ...now() });
      return true;
    }
    const shelf = p.shelf === null ? null : Number(p.shelf);
    json(res, 200, { ok: placeOnShelf(db, profile.id, String(p.uri ?? ""), shelf), ...now() });
    return true;
  }

  /**
   * The sleep timer, "Siste plate" (sleepRunner.ts): the moon on her now sheet, and M. The
   * page reads where the moon is and whether the wall should be dark; `on: true` makes what
   * plays the last record, `on: false` takes that back or wakes a sleeping wall.
   */
  if (route === "/api/speaker/sleep" && method === "GET") {
    json(res, 200, c.sleep.view(profile.id));
    return true;
  }
  if (route === "/api/speaker/sleep") {
    const on = (await body(req)).on;
    if (typeof on !== "boolean") { json(res, 400, { ok: false, error: "on must be a boolean" }); return true; }
    if (on) await c.sleep.start(profile.id); else await c.sleep.cancel(profile.id);
    json(res, 200, c.sleep.view(profile.id));
    return true;
  }
  return false;
}
