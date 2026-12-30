/**
 * "Rop refrenget" on his kiosk (src/ui/src/studio/games/refreng/): his real record plays, and the
 * short line that comes back is his to shout. This file is what it needs of the server:
 *
 *   his songs       ticked in /admin from the ones he plays most. When a song is ticked, its timed
 *                   words are asked for once (lyrics.ts), the refrain is found (refrain.ts), and
 *                   only its times are kept. The words are shown to the parent then, never stored,
 *                   and never sent to his page
 *   where it is     to the millisecond, from the queue Music Assistant last pushed
 *
 * Both kiosks have it (owner, 2026-12-30). His switch is the game's own tick (`studioGames`,
 * "refreng"); hers is a tick beside Synge's, and its door is in that room. On by default, and seen
 * once a song is ticked.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { positionOf, sameUri } from "../ma/position.ts";
import type { Track } from "../ma/types.ts";
import { getAlbum, tracks } from "../store/crate.ts";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";
import { topTracks } from "../store/stats.ts";
import { body, json } from "./http.ts";
import type { createLyrics } from "./lyrics.ts";
import { refrainOf, type Call } from "./refrain.ts";
import { config } from "./config.ts";
import { load as loadSettings } from "./settings.ts";
import { syngeEnabled, syngeRefreng } from "./synge.ts";

const KEY = "refreng";
/** Pictures he can tell apart on one screen, all of them within reach of the arrows. */
export const REFRENG_MAX = 8;
/** How many of his most played the parent chooses among. */
const OFFERED = 30;

export interface RefrengSong { uri: string; n: number; calls: Call[] }

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const isCall = (c: unknown): c is Call => {
  const x = c as Call | null;
  return !!x && num(x.t) && num(x.end) && x.end > x.t && Array.isArray(x.at) && x.at.length > 0 && x.at.every(num);
};
/** The ticked songs. A row that is not one is left out, never an error on his page. */
export function refrengSongs(db: DatabaseSync, profileId: string): RefrengSong[] {
  const v = profileSettings(db, profileId)[KEY];
  return (Array.isArray(v) ? v : []).filter((s): s is RefrengSong =>
    typeof s?.uri === "string" && Number.isInteger(s.n) && Array.isArray(s.calls) && s.calls.length > 0 && s.calls.every(isCall)).slice(0, REFRENG_MAX);
}

/** What a ticked song is now: null when the record or the song has left the store. */
function known(db: DatabaseSync, s: { uri: string; n: number }) {
  const a = getAlbum(db, s.uri), t = a && tracks(db, s.uri).find((x) => x.n === s.n);
  return a && t ? { album: a, track: t } : null;
}
const cover = (id: string | null | undefined, size: number) => (id ? `/imageproxy/${id}?size=${size}&fmt=webp` : null);

export interface RefrengCtx {
  db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string;
  player: () => string;
  ma: () => Promise<Pick<MassClient, "command" | "queue"> | null>;
  lyrics: Pick<ReturnType<typeof createLyrics>, "find">;
  /** The records that stand in his crate now: a song of one that was taken out is not offered. */
  inCrate: (uri: string) => boolean;
}

export const isRefrengRoute = (route: string): boolean => route === "/api/refreng" || route === "/api/refreng/now";

function isOn(db: DatabaseSync, profileId: string): boolean {
  if (profileId !== config.profile.id) return syngeEnabled(db, profileId) && syngeRefreng(db, profileId);
  const s = loadSettings(db);
  return s.studioEnabled && s.studioGames.includes("refreng");
}

/** The child's page. A 404 unless it is on. */
export async function handleRefreng(c: RefrengCtx): Promise<void> {
  const { db, res, route, method, profileId } = c;
  if (method !== "GET" || !isOn(db, profileId)) return json(res, 404, { ok: false });
  const songs = refrengSongs(db, profileId).filter((x) => c.inCrate(x.uri));
  if (route === "/api/refreng") {
    return json(res, 200, { songs: songs.flatMap((x) => {
      const k = known(db, x);
      return k ? [{ uri: x.uri, n: x.n, title: k.track.title, track: k.track.uri, cover: cover(k.album.coverProxyId, 512), calls: x.calls }] : [];
    }) });
  }
  const out = c.player(), client = out ? await c.ma() : null, p = client ? positionOf(client.queue(out), Date.now() / 1000) : null;
  const on = p && songs.find((x) => {
    const uri = known(db, x)?.track.uri;
    return uri && p.trackUri ? sameUri(uri, p.trackUri) : sameUri(x.uri, p.albumUri) && p.trackNumber === x.n;
  });
  return json(res, 200, { now: p ? { playing: p.playing, elapsed: Math.round(p.elapsedSec * 1000) / 1000, duration: p.durationSec, song: on ? { uri: on.uri, n: on.n } : null } : null });
}

/** /admin: what he plays most, which are ticked, and a tick on or off. */
export async function handleRefrengAdmin(c: RefrengCtx): Promise<void> {
  const { db, req, res, method, profileId } = c;
  let said: Record<string, unknown> = {};
  if (method === "PUT") {
    const p = await body(req), uri = String(p.uri ?? ""), n = Number(p.n);
    if (!uri || !Number.isInteger(n) || typeof p.on !== "boolean") return json(res, 400, { ok: false, error: "uri, n, on" });
    const rest = refrengSongs(db, profileId).filter((x) => x.uri !== uri || x.n !== n);
    if (!p.on) setProfileSettings(db, profileId, { [KEY]: rest });
    else {
      const k = known(db, { uri, n });
      if (!k || !c.inCrate(uri)) return json(res, 404, { ok: false, error: "Sangen er ikke på hylla lenger." });
      if (rest.length >= REFRENG_MAX) return json(res, 409, { ok: false, error: `Høyst ${REFRENG_MAX} sanger. Ta bort én først.` });
      const client = await c.ma();
      if (!client || !k.track.uri) return json(res, 503, { ok: false, error: "Music Assistant svarer ikke. Prøv igjen om litt." });
      let found;
      try {
        const track = await client.command<Track | null>("music/item_by_uri", { uri: k.track.uri });
        found = track?.uri ? await c.lyrics.find(client, track) : null;
      } catch (e) {
        console.error(`[refreng] words: ${(e as Error).message}`);
        return json(res, 502, { ok: false, error: "Music Assistant svarte ikke på sangen. Prøv igjen om litt." });
      }
      // LRCLIB answers once in thirty seconds. Not an error, and not "no words": the page asks again by itself.
      if (found?.state === "waiting") return json(res, 202, { ok: true, waiting: true });
      if (found?.state === "failed") return json(res, 502, { ok: false, error: "Fikk ikke svar om teksten. Prøv igjen om litt." });
      const words = found?.state === "found" ? found.lyrics : null;
      if (!words?.synced) return json(res, 422, { ok: false, error: "Fant ingen tekst som følger musikken til denne sangen. Prøv igjen om en halvtime, eller velg en annen." });
      const r = refrainOf(words.lines);
      if (!r) return json(res, 422, { ok: false, error: "Ingen kort linje kommer igjen ofte nok i denne sangen." });
      // Asked for again after the wait: another tick may have landed meanwhile.
      const now = refrengSongs(db, profileId).filter((x) => x.uri !== uri || x.n !== n);
      if (now.length >= REFRENG_MAX) return json(res, 409, { ok: false, error: `Høyst ${REFRENG_MAX} sanger. Ta bort én først.` });
      setProfileSettings(db, profileId, { [KEY]: [...now, { uri, n, calls: r.calls }] });
      said = { phrase: r.phrase, calls: r.calls.length };
    }
  } else if (method !== "GET") return json(res, 405, { ok: false, error: "GET or PUT" });

  const on = refrengSongs(db, profileId), is = (uri: string, n: number) => on.find((x) => x.uri === uri && x.n === n);
  const seen = new Set<string>();
  const list = [...on, ...topTracks(db, profileId, null, OFFERED)].flatMap((x) => {
    const id = `${x.uri}#${x.n}`, k = known(db, x);
    if (seen.has(id) || !k) return [];
    seen.add(id);
    return [{ uri: x.uri, n: x.n, title: k.track.title, artist: k.album.artist, cover: cover(k.album.coverProxyId, 128), calls: is(x.uri, x.n)?.calls.length ?? 0, on: !!is(x.uri, x.n) }];
  });
  return json(res, 200, { ok: true, max: REFRENG_MAX, songs: list, ...said });
}
