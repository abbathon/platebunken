/**
 * His own sounds on the pads (store/studio.ts, ui/src/studio/mine.ts): the routes, called from one
 * line in app.ts.
 *
 * The child's side is the songs' own (`/api/studio/songs`) with the kind `pad` and the pad's number
 * in `meta.slot`; app.ts has already turned away every profile but his, and here it is a 404 until
 * the parent has the studio on:
 *   GET  /api/studio/songs?kind=pad                       { songs }: the pads that have a sound
 *   POST /api/studio/songs?kind=pad&rate=…&meta={"slot"}  raw mono s16; replaces that pad's
 *   GET  /api/studio/songs/pad-….pcm                      one of them; 404 once it is replaced
 *
 * The parent's side, behind /admin's login:
 *   GET    /api/studio/admin/pads        { pads }
 *   GET    /api/studio/admin/pads/<n>    pad n (0-15) as a WAV file
 *   DELETE /api/studio/admin/pads/<n>
 *
 * It is a child's voice. Nothing here writes to the log, and no answer may be kept by a browser:
 * what the parent has deleted must not still lie in the kiosk's cache.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import {
  PAD_MAX_BYTES, deletePad, isPadSlot, padAudio, padSounds, savePad, validPadAudio, validSongMeta, type PadSound,
} from "../store/studio.ts";
import { json, rawBody } from "./http.ts";
import { load } from "./settings.ts";

export interface PadsCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profileId: string;
}

const NEVER_KEPT = { "cache-control": "private, no-store" } as const;

/** As the page knows a song (keep.ts SongMeta). */
const asSong = (p: PadSound) => ({ id: p.id, kind: "pad", madeAt: p.madeAt, rate: p.rate, meta: { slot: p.slot } });

/** Mono s16 with the 44 bytes in front that make it a file any browser plays. */
export function wav(pcm: Uint8Array, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0, "latin1"); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8, "latin1");
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36, "latin1"); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** True when the request was one of these, and is answered. */
export async function handleStudioPads(c: PadsCtx): Promise<boolean> {
  const { db, req, res, route, method, profileId } = c;
  const say = (code: number, x: unknown): true => { json(res, code, x); return true; };

  if (route === "/api/studio/songs" || route.startsWith("/api/studio/songs/")) {
    const q = new URL(req.url ?? "/", "http://x").searchParams;
    const one = /^\/api\/studio\/songs\/pad-(\d{1,2})-[0-9a-z]{1,12}\.pcm$/.exec(route);
    if (!one && !(route === "/api/studio/songs" && q.get("kind") === "pad")) return false;
    if (!load(db, profileId).studioEnabled) return say(404, { ok: false });
    if (one) {
      if (method !== "GET") return false;
      const a = padAudio(db, profileId, Number(one[1]));
      if (!a || route !== `/api/studio/songs/${a.id}.pcm`) return say(404, { ok: false });
      res.writeHead(200, { "content-type": "application/octet-stream", "content-length": a.pcm.length, "x-rate": String(a.rate), ...NEVER_KEPT });
      res.end(a.pcm);
      return true;
    }
    if (method === "GET") return say(200, { songs: padSounds(db, profileId).map(asSong) });
    if (method !== "POST") return false;
    const rate = Number(q.get("rate")), slot = validSongMeta(q.get("meta"))?.slot;
    if (!isPadSlot(slot)) return say(400, { ok: false, error: "slot" });
    const pcm = await rawBody(req, PAD_MAX_BYTES);
    if (!pcm || !validPadAudio(rate, pcm.length)) return say(400, { ok: false, error: "audio" });
    return say(200, { ok: true, song: asSong(savePad(db, profileId, slot, rate, pcm)) });
  }

  if (route === "/api/studio/admin/pads" && method === "GET") {
    return say(200, { pads: padSounds(db, profileId).map(({ slot, madeAt, seconds }) => ({ slot, madeAt, seconds })) });
  }
  const m = /^\/api\/studio\/admin\/pads\/(\d{1,2})$/.exec(route);
  if (!m) return false;
  const slot = Number(m[1]);
  if (method === "DELETE") return say(200, { ok: true, deleted: deletePad(db, profileId, slot) });
  if (method !== "GET") return false;
  const a = padAudio(db, profileId, slot);
  if (!a) return say(404, { ok: false });
  const file = wav(a.pcm, a.rate);
  res.writeHead(200, { "content-type": "audio/wav", "content-length": file.length, ...NEVER_KEPT });
  res.end(file);
  return true;
}
