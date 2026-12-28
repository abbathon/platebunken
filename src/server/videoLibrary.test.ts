/**
 * His video list (videoLibrary.ts) against a fake Jellyfin and a fake ffmpeg: what plays as it is,
 * what is converted (once, one at a time, keyed by id and etag), failures kept with their reason,
 * and the stream and cover served with Range and without ever naming Jellyfin.
 *
 *   node --test src/server/videoLibrary.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { openStore } from "../store/db.ts";
import type { Jellyfin, JfItem } from "./jellyfin.ts";
import { classify, convertArgs, convertedName, createVideoLibrary, findInDir, keepOf, serveFile } from "./videoLibrary.ts";
import type { ProcResult, RunProc } from "./proc.ts";

const ok720 = { codec: "h264", profile: "High", width: 1280, height: 720, bitDepth: 8 };
const item = (id: string, o: Partial<JfItem> = {}): JfItem => ({
  id, entryId: `e-${id}`, title: `T ${id}`, artist: "A", durationSec: 200, etag: `etag-${id}`, imageTag: `img-${id}`,
  path: `/media/x/videoer/${id}.mp4`, container: "mp4", video: ok720, audio: { codec: "aac" }, ...o,
});

test("classify: MP4, H.264 8-bit up to 1080p and AAC play as they are; anything else is converted", () => {
  assert.equal(classify(item("a")).kind, "playable");
  assert.equal(classify(item("a", { container: "mov,mp4,m4a,3gp,3g2,mj2" })).kind, "playable");
  assert.equal(classify(item("a", { video: { ...ok720, width: 1920, height: 1080 } })).kind, "playable");
  assert.equal(classify(item("a", { audio: null })).kind, "playable", "a silent video is fine");
  const hevc = classify(item("b", { container: "mkv", video: { ...ok720, codec: "hevc", height: 2160, width: 3840, bitDepth: 10 }, audio: { codec: "opus" } }));
  assert.equal(hevc.kind, "convert");
  assert.equal(hevc.why, "hevc, 10-bit, 2160p, opus i mkv");
  assert.equal(classify(item("c", { container: "webm" })).kind, "convert");
  assert.equal(classify(item("d", { video: null })).kind, "convert", "nothing known is not playable");
});

test("the converted name is the id and etag only, never a path", () => {
  assert.equal(convertedName("../../etc", "a/b"), "etc-ab.mp4");
  const args = convertArgs("/in.mkv", "/out.mp4.part", null);
  assert.ok(args.includes("+faststart") && args.includes("libx264") && args.includes("aac") && args.includes("high"));
  assert.equal(args.at(-1), "/out.mp4.part");
  assert.ok(convertArgs("http://jf/x", "/o", 'MediaBrowser Token="t"').includes("-headers"));
});

test("findInDir looks a few folders down and ignores hidden ones", () => {
  const dir = mkdtempSync(join(tmpdir(), "pb-find-"));
  try {
    mkdirSync(join(dir, "a", "b"), { recursive: true });
    mkdirSync(join(dir, ".hidden"));
    writeFileSync(join(dir, "a", "b", "x.mkv"), "");
    writeFileSync(join(dir, ".hidden", "y.mkv"), "");
    assert.equal(findInDir(dir, "x.mkv"), join(dir, "a", "b", "x.mkv"));
    assert.equal(findInDir(dir, "y.mkv"), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

function fakeJellyfin(items: JfItem[]) {
  const streams: (string | null)[] = [];
  let fail = false;
  const jf: Jellyfin = {
    async playlistItems() { if (fail) throw new Error("Jellyfin playlist: HTTP 500"); return items.map((i) => ({ ...i })); },
    async addToPlaylist() {},
    async removeFromPlaylist() {},
    async findByFileName() { return null; },
    async image(id) { return new Response(new Uint8Array([0xff, 0xd8, id.length]), { status: 200, headers: { "content-type": "image/jpeg" } }); },
    async stream(id, range) {
      streams.push(range);
      const all = new Uint8Array(100).map((_, i) => i);
      if (range === "bytes=10-19") return new Response(all.slice(10, 20), { status: 206, headers: { "content-type": "video/mp4", "content-length": "10", "content-range": "bytes 10-19/100", "accept-ranges": "bytes", "x-secret": "no" } });
      return new Response(all, { status: 200, headers: { "content-type": "video/mp4", "content-length": "100" } });
    },
    async streamSource(id) { return { url: `http://jf.example/Videos/${id}/stream?static=true`, authorization: 'MediaBrowser Token="tok"' }; },
  };
  return { jf, streams, setFail: (v: boolean) => { fail = v; }, items };
}

/** The end of ffmpeg's log after ebur128. */
const SUMMARY = (lufs: number) => `[Parsed_ebur128_0 @ 0x1] Summary:\n\n  Integrated loudness:\n    I:         ${lufs.toFixed(1)} LUFS\n    Threshold: -20.0 LUFS\n`;

function setup(items: JfItem[], ffmpeg?: (args: readonly string[]) => Partial<ProcResult>, importing?: () => boolean, low: () => boolean = () => false) {
  const root = mkdtempSync(join(tmpdir(), "pb-videos-"));
  const videoDir = join(root, "videos"), cacheDir = join(root, "cache");
  mkdirSync(videoDir);
  const runs: string[][] = [];
  let concurrent = 0, maxConcurrent = 0;
  const run: RunProc = async (_bin, args) => {
    runs.push([...args]);
    concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
    await new Promise((r) => setTimeout(r, 5));
    concurrent--;
    const r = ffmpeg?.(args) ?? {};
    const heard = args.at(-1) === "-";   // a measurement of the loudness: it writes nothing
    if ((r.code ?? 0) === 0 && !heard) writeFileSync(args.at(-1)!, "converted");
    return { code: 0, stdout: "", stderr: heard ? SUMMARY(-9.4) : "", timedOut: false, spawnError: null, ...r };
  };
  const db = openStore(":memory:");
  const fake = fakeJellyfin(items);
  const lib = createVideoLibrary({ db, jellyfin: fake.jf, cacheDir, videoDir, ffmpegBin: "ffmpeg", importing, run, log: () => {},
    disk: () => ({ freeBytes: low() ? 1e9 : 9e10, sizeBytes: 1e11, low: low() }) });
  /** Conversions only: the ffmpeg calls with sound (frames and preview clips have none). */
  const convs = () => runs.filter((a) => a.includes("-c:a"));
  /** What each measurement of the loudness read. */
  const heard = () => runs.filter((a) => a.at(-1) === "-").map((a) => a[a.indexOf("-i") + 1]);
  return { root, videoDir, cacheDir, db, lib, fake, run, runs, convs, heard, max: () => maxConcurrent, done: () => rmSync(root, { recursive: true, force: true }) };
}

test("sync keeps the playlist in order; what needs it is converted once, one at a time", async (t) => {
  const s = setup([item("a"), item("b", { container: "mkv", video: { ...ok720, codec: "vp9" } }), item("c", { container: "webm" })]);
  t.after(s.done);
  writeFileSync(join(s.videoDir, "b.mp4"), "the local file");
  await s.lib.sync();
  await s.lib.idle();
  const l = s.lib.list();
  assert.deepEqual(l.map((v) => v.id), ["a", "b", "c"]);
  assert.deepEqual(l.map((v) => v.ready), [true, true, true]);
  assert.equal(s.convs().length, 2);
  assert.equal(s.max(), 1, "one ffmpeg at a time");
  assert.equal(s.convs()[0][s.convs()[0].indexOf("-i") + 1], join(s.videoDir, "b.mp4"), "the mounted file when it is there");
  assert.equal(s.convs()[1][s.convs()[1].indexOf("-i") + 1], "http://jf.example/Videos/c/stream?static=true", "else Jellyfin's stream");
  // After the conversions: frames and a preview clip for each, placed by hand, so keyed by Jellyfin id.
  assert.deepEqual(l.map((v) => v.key), ["jf_a", "jf_b", "jf_c"]);
  assert.deepEqual(l.map((v) => v.assets), [1, 2, 3].map(() => ({ frames: 10, preview: true })));
  const runsBefore = s.runs.length;
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.convs().length, 2, "never converted twice");
  assert.equal(s.runs.length, runsBefore, "frames are not made twice");
  // A changed file (new etag) is converted again, and the old copy is pruned.
  s.fake.items[2] = { ...s.fake.items[2], etag: "etag-c2" };
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.convs().length, 3);
  assert.deepEqual(readdirSync(join(s.cacheDir, "converted")).sort(), [convertedName("b", "etag-b"), convertedName("c", "etag-c2")]);
});

test("loudness: every video already here is measured by itself, once, last, one at a time, from the copy he hears", async (t) => {
  const s = setup([item("a"), item("b", { container: "mkv" }), item("c")]);
  t.after(s.done);
  writeFileSync(join(s.videoDir, "a.mp4"), "the local file");
  await s.lib.sync();
  await s.lib.idle();
  assert.deepEqual(s.heard(), [
    join(s.videoDir, "a.mp4"),
    join(s.cacheDir, "converted", convertedName("b", "etag-b")),
    "http://jf.example/Videos/c/stream?static=true",
  ], "in playlist order: the folder's file, the converted copy, else the stream");
  const first = s.runs.findIndex((a) => a.at(-1) === "-");
  assert.ok(s.runs.slice(first).every((a) => a.at(-1) === "-"), "after every conversion and every frame");
  assert.equal(s.max(), 1, "one ffmpeg at a time");
  assert.deepEqual(s.lib.list().map((v) => v.lufs), [-9.4, -9.4, -9.4]);
  // The next sync, and a restart, read nothing again.
  await s.lib.sync();
  await s.lib.idle();
  const again = createVideoLibrary({ db: s.db, jellyfin: s.fake.jf, cacheDir: s.cacheDir, videoDir: s.videoDir, ffmpegBin: "ffmpeg", run: s.run, log: () => {} });
  await again.sync();
  await again.idle();
  assert.equal(s.heard().length, 3);
  assert.deepEqual(again.list().map((v) => v.lufs), [-9.4, -9.4, -9.4]);
});

test("loudness: nothing is measured beside an import, and the next sync goes on with what is left", async (t) => {
  let importing = true;
  const s = setup([item("a"), item("b"), item("c")], (args) => {
    if (args.at(-1) === "-") importing = true;   // an import starts while the first is measured
    return {};
  }, () => importing);
  t.after(s.done);
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.heard().length, 0);
  assert.deepEqual(s.lib.list().map((v) => v.lufs), [null, null, null]);
  importing = false;
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.heard().length, 1, "the one running ends, and no other starts");
  for (let i = 0; i < 2; i++) { importing = false; await s.lib.sync(); await s.lib.idle(); }
  assert.deepEqual(s.lib.list().map((v) => v.lufs), [-9.4, -9.4, -9.4]);
  await s.lib.measured();
});

test("loudness: one that cannot be measured is left until a restart, and holds up nothing; one that does not play is not read", async (t) => {
  const s = setup([item("a"), item("x", { container: "avi" }), item("c")], (args) => {
    if (args.at(-1) === "-" && args.some((v) => v.includes("/a/"))) return { code: 1, stderr: "Stream map '0:a:0' matches no streams.\n" };
    if (args.includes("-c:a")) return { code: 1, stderr: "Invalid data\n" };
    return {};
  });
  t.after(s.done);
  for (let i = 0; i < 2; i++) { await s.lib.sync(); await s.lib.idle(); }
  assert.deepEqual(s.heard().map((u) => u.split("/")[4]), ["a", "c"]);
  assert.deepEqual(s.lib.list().map((v) => v.lufs), [null, null, -9.4]);
});

test("a failed conversion keeps its reason, is not retried by itself, and is retried by hand", async (t) => {
  let fail = true;
  const s = setup([item("x", { container: "avi", video: { ...ok720, codec: "mpeg4" } })],
    () => (fail ? { code: 1, stderr: "x.avi: Invalid data found when processing input\n" } : {}));
  t.after(s.done);
  await s.lib.sync();
  await s.lib.idle();
  const [v] = s.lib.list();
  assert.equal(v.ready, false);
  assert.match(v.failed!, /Invalid data/);
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.convs().length, 1, "a failure waits for the parent");
  fail = false;
  assert.equal(s.lib.retryConversion("x"), true);
  await s.lib.idle();
  assert.equal(s.lib.list()[0].ready, true);
  assert.equal(s.lib.list()[0].failed, null);
});

test("Jellyfin down: the last list stays, and the error is said", async (t) => {
  const s = setup([item("a")]);
  t.after(s.done);
  await s.lib.sync();
  s.fake.setFail(true);
  await s.lib.sync();
  assert.equal(s.lib.list().length, 1);
  assert.match(s.lib.status().error!, /HTTP 500/);
  // And a fresh start reads the kept list from the store before Jellyfin answers.
  const again = createVideoLibrary({ db: s.db, jellyfin: s.fake.jf, cacheDir: s.cacheDir, videoDir: s.videoDir, ffmpegBin: "ffmpeg", log: () => {} });
  assert.deepEqual(again.list().map((v) => v.id), ["a"]);
});

test("serving: Jellyfin's stream with Range passed through, the converted copy from disk, only listed ids", async (t) => {
  const s = setup([item("a"), item("b", { container: "mkv" }), item("n", { container: "mkv" })], (args) => (args.includes("http://jf.example/Videos/n/stream?static=true") ? { code: 1 } : {}));
  t.after(s.done);
  await s.lib.sync();
  await s.lib.idle();
  const server = createServer((req, res) => {
    const [, , id, cover] = (req.url ?? "").split("/");
    void (cover ? s.lib.serveCover(res, id) : s.lib.serveVideo(req, res, id));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const part = await fetch(`${base}/video/a`, { headers: { range: "bytes=10-19" } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 10-19/100");
  assert.equal(part.headers.get("accept-ranges"), "bytes");
  assert.equal(part.headers.get("x-secret"), null, "only the headers a video needs");
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.equal(s.fake.streams.at(-1), "bytes=10-19");

  const whole = await fetch(`${base}/video/b`);
  assert.equal(whole.status, 200);
  assert.equal(await whole.text(), "converted");
  const tail = await fetch(`${base}/video/b`, { headers: { range: "bytes=3-" } });
  assert.equal(tail.status, 206);
  assert.equal(tail.headers.get("content-range"), "bytes 3-8/9");
  assert.equal(await tail.text(), "verted");
  const past = await fetch(`${base}/video/b`, { headers: { range: "bytes=50-" } });
  assert.equal(past.status, 416);
  await past.arrayBuffer();

  assert.equal((await fetch(`${base}/video/zzz`)).status, 404, "not in the playlist: not served");
  assert.equal((await fetch(`${base}/video/n`)).status, 409, "not converted (yet): not served");

  const cov = await fetch(`${base}/video/a/cover`);
  assert.equal(cov.status, 200);
  assert.equal(cov.headers.get("content-type"), "image/jpeg");
  await cov.arrayBuffer();
  assert.ok(existsSync(join(s.cacheDir, "covers")), "kept on disk");
});

test("a conversion copies what is already right: H.264 video, AAC sound", () => {
  const both = convertArgs("in.mkv", "out.mp4", null, keepOf({ video: { codec: "h264", profile: "High", width: 1280, height: 720, bitDepth: 8 }, audio: { codec: "aac" } }));
  assert.deepEqual([both[both.indexOf("-c:v") + 1], both[both.indexOf("-c:a") + 1]], ["copy", "copy"], "a remux only");
  assert.equal(both.includes("-vf"), false);
  const sound = convertArgs("in.webm", "out.mp4", null, keepOf({ video: { codec: "h264", profile: "High", width: 1280, height: 720, bitDepth: 8 }, audio: { codec: "opus" } }));
  assert.deepEqual([sound[sound.indexOf("-c:v") + 1], sound[sound.indexOf("-c:a") + 1]], ["copy", "aac"], "only the sound is encoded");
  const tenBit = keepOf({ video: { codec: "h264", profile: "High 10", width: 1920, height: 1080, bitDepth: 10 }, audio: null });
  assert.equal(tenBit.video, false, "10-bit H.264 does not play on the kiosk: encoded");
  const all = convertArgs("in.webm", "out.mp4", null);
  assert.equal(all[all.indexOf("-c:v") + 1], "libx264");
});

test("a seek or a closed tab lets go of the file; it does not hold it open for good", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pb-serve-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "clip.mp4");
  writeFileSync(path, Buffer.alloc(4 * 1024 * 1024));
  // Open file descriptors of this process, as the kernel lists them.
  const fds = () => readdirSync("/dev/fd").length;
  // One whole read first, so whatever the first async file read sets up is not counted.
  await new Promise<void>((r) => createReadStream(path, { end: 0 }).on("close", () => r()).resume());
  const before = fds();

  // A response that never drains, then goes away: what a <video> seeking elsewhere looks like.
  const res = Object.assign(new PassThrough({ highWaterMark: 1 }), { statusCode: 0, setHeader() {} });
  serveFile({ headers: {}, method: "GET" } as IncomingMessage, res as unknown as ServerResponse, path, "video/mp4");
  await new Promise((r) => setTimeout(r, 50));
  res.destroy();
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(fds(), before, "the read stream must close with the response");
});

test("the store refuses to keep a failure: it is known all the same, tried once, and the loop goes on", async (t) => {
  const bad = item("x", { container: "avi", video: { ...ok720, codec: "mpeg4" } });
  const s = setup([bad, item("y", { container: "webm" })], (a) => (a.some((p) => p.includes("/x-")) ? { code: 1, stderr: "x.avi: Invalid data\n" } : {}));
  t.after(s.done);
  s.db.exec("CREATE TRIGGER full BEFORE INSERT ON setting WHEN NEW.key = 'videoConvertFailures' BEGIN SELECT RAISE(FAIL, 'database or disk is full'); END");
  s.db.exec("CREATE TRIGGER full2 BEFORE UPDATE ON setting WHEN NEW.key = 'videoConvertFailures' BEGIN SELECT RAISE(FAIL, 'database or disk is full'); END");
  await s.lib.sync();
  await s.lib.idle();
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.convs().length, 2, "each once");
  assert.match(s.lib.list()[0].failed!, /Invalid data/);
  assert.equal(s.lib.list()[1].ready, true);
});

test("an error out of the loop does not end the server; the next sync goes on", async (t) => {
  const s = setup([item("w", { container: "webm" })], undefined, undefined, () => { if (broken) throw new Error("no answer"); return false; });
  let broken = true;
  t.after(s.done);
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.convs().length, 0);
  broken = false;
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.lib.list()[0].ready, true);
});

test("the disk is almost full: nothing is converted and nothing is marked as failed, until there is room", async (t) => {
  let low = true;
  const s = setup([item("w", { container: "webm" }), item("a")], undefined, undefined, () => low);
  t.after(s.done);
  await s.lib.sync();
  await s.lib.idle();
  assert.deepEqual([s.runs.length, s.lib.list()[0].failed], [0, null]);
  low = false;
  await s.lib.sync();
  await s.lib.idle();
  assert.equal(s.lib.list()[0].ready, true);
});
