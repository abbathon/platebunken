/**
 * His music videos through the real app (app.ts → videoRoutes.ts): only his profile gets them,
 * nothing answers when the feature is off, the parent's side takes /admin's login, the stream
 * never names Jellyfin, and "Slett fila" needs its confirmation.
 *
 *   node --test src/server/videoRoutes.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-videos-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
process.env.NOTE_PIN = "246810";
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { createProfile } = await import("../store/profiles.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { createVideoLibrary } = await import("./videoLibrary.ts");
const { createVideoImporter } = await import("./videoImport.ts");
const { save } = await import("./settings.ts");
type Jellyfin = import("./jellyfin.ts").Jellyfin;
type JfItem = import("./jellyfin.ts").JfItem;

const KID = config.profile.id;
const SIS = "child_b";
const TOKEN = "secret-jellyfin-token";

const vid = (id: string): JfItem => ({
  id, entryId: `e-${id}`, title: `Song ${id}`, artist: "Band", durationSec: 180, etag: "x", imageTag: `img${id}`,
  path: `/media/x/Band - Song ${id} [${id.padEnd(11, "x")}].mp4`, container: "mp4",
  video: { codec: "h264", profile: "High", width: 1280, height: 720, bitDepth: 8 }, audio: { codec: "aac" },
});

/** `on`: the server has Jellyfin. `enabled`: the parent switched videos on in /admin (default off). */
async function serve(t: import("node:test").TestContext, on = true, enabled = true) {
  const root = mkdtempSync(join(tmpdir(), "pb-vr-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const videoDir = join(root, "videos");
  mkdirSync(videoDir);
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  if (enabled) save(db, { videosEnabled: true }, KID);
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const playlist = [vid("v1"), vid("v2")];
  const removed: string[][] = [];
  const jellyfin: Jellyfin = {
    async playlistItems() { return playlist.map((p) => ({ ...p })); },
    async addToPlaylist() {},
    async removeFromPlaylist(e) { removed.push([...e]); },
    async findByFileName() { return null; },
    async image() { return new Response(new Uint8Array([1]), { status: 200 }); },
    async stream(_id, range) {
      return range
        ? new Response("ab", { status: 206, headers: { "content-type": "video/mp4", "content-range": "bytes 0-1/4", "content-length": "2" } })
        : new Response("abcd", { status: 200, headers: { "content-type": "video/mp4", "content-length": "4" } });
    },
    async streamSource(id) { return { url: `http://jf/Videos/${id}`, authorization: `MediaBrowser Token="${TOKEN}"` }; },
  };
  const run = async () => ({ code: 0, stdout: "2026.12.06\n", stderr: "", timedOut: false, spawnError: null });
  const library = createVideoLibrary({ db, jellyfin, cacheDir: join(root, "cache"), videoDir, ffmpegBin: "ffmpeg", run, log: () => {} });
  const importer = createVideoImporter({ db, jellyfin, library, videoDir, cacheDir: join(root, "cache"), ytdlpBin: "yt-dlp", ffmpegBin: "ffmpeg", run, log: () => {} });
  importer.stop(); // the worker is not under test here: imports stay queued
  await library.sync();
  writeFileSync(join(videoDir, "Band - Song v1 [v1xxxxxxxxx].mp4"), "file");
  const server: Server = createServer(createApp(db, on ? { videos: { profileId: KID, library, importer, cacheDir: join(root, "cache") } } as never : {} as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { body?: unknown; profile?: string; pin?: boolean; range?: string } = {}) => {
    const headers: Record<string, string> = {};
    if (o.body !== undefined) headers["content-type"] = "application/json";
    if (o.profile) headers["x-platebunken-profile"] = o.profile;
    if (o.range) headers.range = o.range;
    if ((path.startsWith("/api/review") || path === "/api/profiles") && o.pin !== false) headers["x-platebunken-pin"] = "246810";
    const r = await fetch(base + path, { method: o.body !== undefined ? "POST" : "GET", headers, body: o.body !== undefined ? JSON.stringify(o.body) : undefined });
    const text = await r.text();
    return { status: r.status, text, headers: r.headers, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { db, call, removed, playlist };
}

test("his kiosk gets his list in playlist order; her kiosk gets 404", async (t) => {
  const { call } = await serve(t);
  const his = await call("/api/videos");
  assert.equal(his.status, 200);
  assert.deepEqual(his.json.videos.map((v: { id: string }) => v.id), ["v1", "v2"]);
  assert.equal(his.json.open, true);
  assert.deepEqual(his.json.videos[0], {
    id: "v1", title: "Song v1", artist: "Band", durationSec: 180, ready: true, picture: "/video/v1/cover?t=imgv1",
    frames: [], preview: null, record: null, gain: 0.5623, plays: 0, isNew: true,
  });
  assert.equal((await call("/api/videos", { profile: SIS })).status, 404);
  assert.equal((await call("/video/v1", { profile: SIS })).status, 404);
  assert.equal((await call("/api/videos", { profile: "nobody" })).status, 404);
});

test("the stream: Range through, 206, and nothing that names Jellyfin", async (t) => {
  const { call } = await serve(t);
  const part = await call("/video/v1", { range: "bytes=0-1" });
  assert.equal(part.status, 206);
  assert.equal(part.text, "ab");
  assert.equal(part.headers.get("content-range"), "bytes 0-1/4");
  const whole = await call("/video/v2");
  assert.equal(whole.status, 200);
  assert.equal(whole.text, "abcd");
  assert.equal((await call("/video/not-listed")).status, 404);
  assert.equal((await call("/video/..%2Fetc")).status, 404);
  assert.equal((await call("/video/v1/cover")).status, 200);
});

test("off: every video route is a 404, and /api/profiles marks no profile", async (t) => {
  const { call } = await serve(t, false);
  assert.equal((await call("/api/videos")).status, 404);
  assert.equal((await call("/video/v1")).status, 404);
  assert.equal((await call("/api/review/videos")).status, 404);
  const p = await call("/api/profiles");
  assert.ok(p.json.profiles.every((x: { videos: boolean }) => x.videos === false));
});

test("the parent's side takes the login, and says what /admin needs", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/review/videos", { pin: false })).status, 401);
  assert.equal((await call("/api/review/videos/import", { pin: false, body: { text: "https://youtu.be/aaaaaaaaaaa" } })).status, 401);
  const r = await call("/api/review/videos");
  assert.equal(r.status, 200);
  assert.equal(r.json.ytdlp, "2026.12.06");
  assert.equal(r.json.profileId, KID);
  assert.deepEqual(r.json.list.map((v: { id: string; kind: string }) => [v.id, v.kind]), [["v1", "playable"], ["v2", "playable"]]);
  assert.equal(r.text.includes(TOKEN), false);
  const p = await call("/api/profiles");
  assert.equal(p.json.profiles.find((x: { id: string }) => x.id === KID).videos, true);
  assert.equal(p.json.profiles.find((x: { id: string }) => x.id === SIS).videos, false);
});

test("import queues links; nonsense is a 400; a pasted link twice is not queued twice", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/review/videos/import", { body: { text: "hello" } })).status, 400);
  const a = await call("/api/review/videos/import", { body: { text: "https://youtu.be/aaaaaaaaaaa\nhttps://vimeo.com/1" } });
  assert.equal(a.status, 200);
  assert.equal(a.json.added, 1);
  assert.deepEqual(a.json.bad, ["https://vimeo.com/1"]);
  const b = await call("/api/review/videos/import", { body: { text: "https://www.youtube.com/watch?v=aaaaaaaaaaa" } });
  assert.equal(b.json.added, 0);
  assert.equal(b.json.existing[0].state, "venter");
  const list = await call("/api/review/videos");
  assert.equal(list.json.imports[0].youtubeId, "aaaaaaaaaaa");
  assert.equal((await call("/api/review/videos/retry", { body: { id: list.json.imports[0].id } })).status, 409, "only a failed one");
});

test("Fjern fra lista and Slett fila: the second only with confirm", async (t) => {
  const { call, removed } = await serve(t);
  assert.equal((await call("/api/review/videos/remove", { body: { id: "v2" } })).status, 200);
  assert.deepEqual(removed, [["e-v2"]]);
  assert.equal((await call("/api/review/videos/delete", { body: { id: "v1" } })).status, 400);
  const del = await call("/api/review/videos/delete", { body: { id: "v1", confirm: true } });
  assert.equal(del.status, 200);
  assert.deepEqual(del.json.deleted, ["Band - Song v1 [v1xxxxxxxxx].mp4"]);
  assert.equal((await call("/api/review/videos/delete", { body: { id: "nope", confirm: true } })).status, 404);
  assert.equal((await call("/api/review/videos/sync", { body: {} })).status, 200);
});

test("switched off in /admin, the default: his routes are 404 until the parent turns them on", async (t) => {
  const { call } = await serve(t, true, false);
  assert.equal((await call("/api/videos")).status, 404);
  assert.equal((await call("/video/v1")).status, 404);
  const r = await call("/api/review/videos");
  assert.equal(r.json.enabled, false, "the parent still sees the list, to get it ready");
  assert.equal((await call("/api/review/videos/settings", { pin: false, body: { enabled: true } })).status, 401);
  const on = await call("/api/review/videos/settings", { body: { enabled: true } });
  assert.equal(on.json.enabled, true);
  assert.equal((await call("/api/videos")).status, 200);
});

test("video hours: outside them the shelf is closed and lists nothing", async (t) => {
  const { call, db } = await serve(t);
  const hh = (h: number) => `${String((new Date().getHours() + h) % 24).padStart(2, "0")}:00`;
  assert.equal((await call("/api/review/videos/settings", { body: { hours: { from: "25:00", to: "07:00" } } })).status, 400);
  const set = await call("/api/review/videos/settings", { body: { hours: { from: hh(2), to: hh(3) } } });
  assert.equal(set.json.openNow, false);
  const r = await call("/api/videos");
  assert.deepEqual(r.json, { open: false, videos: [] });
  await call("/api/review/videos/settings", { body: { hours: null } });
  assert.equal((await call("/api/videos")).json.open, true);
  // Bedtime closes them too, whatever the video hours say (bedtime.ts).
  const clock = (min: number) => new Date(Date.now() + min * 60_000).toTimeString().slice(0, 5);
  save(db, { bedtime: { from: clock(-5), until: clock(60), starts: null } });
  const night = await call("/api/videos");
  assert.equal(night.json.open, false);
  assert.deepEqual(night.json.videos, []);
  assert.equal((await call("/api/review/videos")).json.openNow, false, "and /admin says the same");
  assert.equal((await call("/api/review/videos/settings", { body: { hours: null } })).json.openNow, false);
  save(db, { bedtime: null });
  assert.equal((await call("/api/videos")).json.open, true);
});

test("watched: a new video stays first until he has watched it, then most watched leads", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/videos/watched", { body: { id: "nope" } })).status, 404);
  assert.equal((await call("/api/videos/watched", { body: { id: "v2" } })).status, 200);
  let l = (await call("/api/videos")).json.videos;
  assert.deepEqual(l.map((v: { id: string; isNew: boolean; plays: number }) => [v.id, v.isNew, v.plays]), [["v1", true, 0], ["v2", false, 1]]);
  await call("/api/videos/watched", { body: { id: "v1" } });
  await call("/api/videos/watched", { body: { id: "v2" } });
  l = (await call("/api/videos")).json.videos;
  assert.deepEqual(l.map((v: { id: string }) => v.id), ["v2", "v1"], "most watched first");
  assert.equal((await call("/api/review/videos")).json.list.find((v: { id: string }) => v.id === "v2").plays, 2);
});

test("the parent's choices: a record must be one of his, a picture one of the frames", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/review/videos/choice", { body: { id: "v1", record: "qobuz://album/nope" } })).status, 400);
  assert.equal((await call("/api/review/videos/choice", { body: { id: "v1", picture: 40 } })).status, 400);
  assert.equal((await call("/api/review/videos/choice", { body: { id: "zz", record: "" } })).status, 404);
  assert.equal((await call("/api/review/videos/choice", { body: { id: "v1", record: "", picture: 2 } })).status, 200);
  const v1 = (await call("/api/review/videos")).json.list.find((v: { id: string }) => v.id === "v1");
  assert.equal(v1.recordNone, true);
  assert.equal(v1.picture, 2);
  // No frames were made (the fake ffmpeg writes nothing), so the tile keeps the thumbnail.
  assert.equal((await call("/api/videos")).json.videos[0].picture, "/video/v1/cover?t=imgv1");
  assert.equal((await call("/video/v1/frame/2")).status, 404);
  assert.equal((await call("/api/review/videos/approve", { body: { importId: 99 } })).status, 409);
});
